import {after, before, describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {startServer} from './server-helper.js';

function localIsoDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

describe('Booking API characterization (pre-refactor)', () => {
  let server;

  before(async () => {
    server = await startServer();
  });

  after(async () => {
    await server.stop();
  });

  it('GET /api/bookings without owner returns all owners sorted, while ?owner filters strictly', async () => {
    const allRes = await server.api('/api/bookings');
    assert.equal(allRes.status, 200);
    const owners = new Set(allRes.body.map((b) => b.owner));
    assert.ok(owners.has('Nam'));
    assert.ok(owners.has('Hà'));

    for (let i = 1; i < allRes.body.length; i += 1) {
      const prev = allRes.body[i - 1];
      const curr = allRes.body[i];
      const prevKey = `${prev.date}|${prev.startTime}|${String(prev.id).padStart(6, '0')}`;
      const currKey = `${curr.date}|${curr.startTime}|${String(curr.id).padStart(6, '0')}`;
      assert.ok(prevKey <= currKey, `Expected sorted order: ${prevKey} <= ${currKey}`);
    }

    const namRes = await server.api('/api/bookings?owner=Nam');
    assert.equal(namRes.status, 200);
    assert.ok(namRes.body.length > 0);
    assert.ok(namRes.body.every((b) => b.owner === 'Nam'));
  });

  it('POST /api/bookings rejects weekly series when all weeks conflict or weeks is out of range', async () => {
    for (const badWeeks of [13, 2.5, '3']) {
      const res = await server.api('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          roomId: 1,
          owner: 'Nam',
          title: 'Lặp sai số tuần',
          date: '2031-03-01',
          startTime: '09:00',
          endTime: '10:00',
          repeatWeekly: true,
          weeks: badWeeks,
        }),
      });
      assert.equal(res.status, 400);
      assert.equal(res.body.error, 'Số tuần lặp phải là số nguyên từ 2 đến 12');
    }

    // Occupy both weeks of a 2-week series
    for (const d of ['2031-03-01', '2031-03-08']) {
      const block = await server.api('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          roomId: 1,
          owner: 'Hà',
          title: 'Chặn toàn bộ',
          date: d,
          startTime: '09:00',
          endTime: '10:00',
        }),
      });
      assert.equal(block.status, 201);
    }

    const allConflict = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: 'Nam',
        title: 'Lặp trùng hết',
        date: '2031-03-01',
        startTime: '09:00',
        endTime: '10:00',
        repeatWeekly: true,
        weeks: 2,
        skipConflicts: true,
      }),
    });
    assert.equal(allConflict.status, 409);
    assert.equal(allConflict.body.error, 'Tất cả các tuần được chọn đều đã có lịch đặt');
  });

  it('POST /api/bookings/:id/cancel with empty body cancels once and is idempotent for future cancelled booking', async () => {
    const createRes = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 2,
        owner: 'Nam',
        title: 'Hủy bằng POST body rỗng',
        date: '2031-04-01',
        startTime: '10:00',
        endTime: '11:00',
      }),
    });
    assert.equal(createRes.status, 201);

    const created = (await server.api('/api/bookings?owner=Nam')).body.find(
      (b) => b.title === 'Hủy bằng POST body rỗng' && b.date === '2031-04-01',
    );
    assert.ok(created);

    const firstCancel = await server.api(`/api/bookings/${created.id}/cancel`, {
      method: 'POST',
    });
    assert.equal(firstCancel.status, 200);
    assert.deepEqual(firstCancel.body, {
      ok: true,
      id: created.id,
      status: 'cancelled',
      cancelledIds: [created.id],
    });

    const secondCancel = await server.api(`/api/bookings/${created.id}/cancel`, {
      method: 'POST',
    });
    assert.equal(secondCancel.status, 200);
    assert.deepEqual(secondCancel.body, {
      ok: true,
      id: created.id,
      status: 'cancelled',
      cancelledIds: [],
    });
  });

  it('PATCH /api/bookings/:id/cancel with scope=following returns 409 when all remaining occurrences have already passed', async () => {
    const startDate = localIsoDate(-14);
    const seriesRes = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 3,
        owner: 'Nam',
        title: 'Chuỗi đã qua hoàn toàn',
        date: startDate,
        startTime: '08:00',
        endTime: '09:00',
        repeatWeekly: true,
        weeks: 2,
      }),
    });
    assert.equal(seriesRes.status, 201);

    const occurrences = (await server.api('/api/bookings?owner=Nam')).body.filter(
      (b) => b.seriesId === seriesRes.body.seriesId,
    );
    assert.equal(occurrences.length, 2);

    const cancelRes = await server.api(`/api/bookings/${occurrences[0].id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'following'}),
    });
    assert.equal(cancelRes.status, 409);
    assert.equal(cancelRes.body.error, 'Không thể hủy lịch đã bắt đầu hoặc đã qua');
  });

  it('PATCH /api/bookings/:id/reschedule validates malformed JSON, rejects POST, and persists move onto a cancelled slot', async () => {
    const date = '2031-05-10';
    await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: 'Nam',
        title: 'Lịch sẽ hủy để nhường chỗ',
        date,
        startTime: '14:00',
        endTime: '15:00',
      }),
    });
    await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: 'Nam',
        title: 'Lịch sẽ đổi sang giờ đã hủy',
        date,
        startTime: '10:00',
        endTime: '11:00',
      }),
    });

    const list = (await server.api('/api/bookings?owner=Nam')).body.filter((b) => b.date === date);
    const toCancel = list.find((b) => b.title === 'Lịch sẽ hủy để nhường chỗ');
    const toMove = list.find((b) => b.title === 'Lịch sẽ đổi sang giờ đã hủy');

    // Malformed JSON -> 400
    const badJson = await server.api(`/api/bookings/${toMove.id}/reschedule`, {
      method: 'PATCH',
      body: '{not-json',
    });
    assert.equal(badJson.status, 400);
    assert.equal(badJson.body.error, 'Dữ liệu không hợp lệ');

    // POST method is not supported on reschedule -> 404
    const wrongMethod = await server.api(`/api/bookings/${toMove.id}/reschedule`, {
      method: 'POST',
      body: JSON.stringify({startTime: '14:00', endTime: '15:00'}),
    });
    assert.equal(wrongMethod.status, 404);

    // Cancel 14:00-15:00 then move 10:00-11:00 into 14:00-15:00
    assert.equal(
      (await server.api(`/api/bookings/${toCancel.id}/cancel`, {method: 'PATCH'})).status,
      200,
    );

    const moved = await server.api(`/api/bookings/${toMove.id}/reschedule`, {
      method: 'PATCH',
      body: JSON.stringify({startTime: '14:00', endTime: '15:00'}),
    });
    assert.equal(moved.status, 200);
    assert.deepEqual(moved.body, {
      ok: true,
      id: toMove.id,
      startTime: '14:00',
      endTime: '15:00',
    });

    const afterBookings = (await server.api('/api/bookings?owner=Nam')).body;
    const updated = afterBookings.find((b) => b.id === toMove.id);
    assert.equal(updated.startTime, '14:00');
    assert.equal(updated.endTime, '15:00');

    const roomsRes = await server.api(`/api/rooms?date=${date}`);
    const room1 = roomsRes.body.find((r) => r.id === 1);
    assert.deepEqual(room1.bookedSlots, [{startTime: '14:00', endTime: '15:00'}]);
  });

  it('GET /api/rooms without date omits bookedSlots and unknown /api/* returns 404', async () => {
    const roomsRes = await server.api('/api/rooms');
    assert.equal(roomsRes.status, 200);
    assert.equal(roomsRes.body.length, 3);
    assert.equal('bookedSlots' in roomsRes.body[0], false);

    const unknownRes = await server.api('/api/does-not-exist');
    assert.equal(unknownRes.status, 404);
    assert.equal(unknownRes.body.error, 'Không tìm thấy');
  });
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {todayIST,monthBefore,startIST,endIST,daysInMonth} from '../src/dates.js';
test('today follows Indian time',()=>{assert.equal(todayIST(new Date('2026-12-28T18:29:59Z')),'2026-12-28');assert.equal(todayIST(new Date('2026-12-28T18:30:00Z')),'2026-12-29')});
test('one month back clamps to the end of shorter months',()=>{assert.equal(monthBefore('2026-12-28'),'2026-11-28');assert.equal(monthBefore('2026-03-31'),'2026-02-28');assert.equal(monthBefore('2026-01-15'),'2025-12-15');assert.equal(daysInMonth(2028,2),29)});
test('a date range covers whole Indian days',()=>{assert.equal(startIST('2026-12-28'),'2026-12-27T18:30:00.000Z');assert.equal(endIST('2026-12-28'),'2026-12-28T18:30:00.000Z')});

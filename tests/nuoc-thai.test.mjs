import test from 'node:test';
import assert from 'node:assert/strict';
import { nhomNuocThai } from '../src/xem/nuoc-thai.js';
import { layDuLieu } from '../src/xem/dashboard/du-lieu.js';

const DU = layDuLieu('nuoc-thai');

test('trạm xử lý nước thải: chỉ có số chủ đầu tư công bố, không có chỉ tiêu đo', () => {
  const nhom = nhomNuocThai({ k: 'lo:HT-01', l: 'xlnt' }, DU);
  assert.deepEqual(nhom, [{ ten: 'Xử lý nước thải', nguon: 'amatavn.com', dong: [
    ['Trạm', 'Trạm xử lý nước thải số 2'], ['Công suất xử lý toàn KCN', '16.000 m³/ngày'], ['Lượng nước thải tính theo', '80 % lượng nước cấp sử dụng hàng tháng']] }]);
  assert.doesNotMatch(JSON.stringify(nhom), /COD|TSS|NH4|pH/);
});

test('không phải trạm có tên, hoặc thiếu dữ liệu → không có nhóm', () => {
  for (const m of [{ k: 'lo:HT-02', l: 'cap-nuoc' }, { k: 'lo:HT-09', l: 'xlnt' }, { k: 'ifc:abc', l: 'xlnt' }, { k: 'lo:toString', l: 'xlnt' }, null]) assert.deepEqual(nhomNuocThai(m, DU), []);
  assert.deepEqual(nhomNuocThai({ k: 'lo:HT-01', l: 'xlnt' }, null), []);
});

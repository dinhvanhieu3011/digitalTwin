---
name: songkhoai-postgis-layers
description: "Lớp SHP Sông Khoai nằm trong PostGIS kcnsongkhoai (14.225.11.8, schema geogis); bảng lô/đường/nước nào dùng"
metadata:
  node_type: memory
  type: reference
  originSessionId: cf35f9ce-fd3a-432a-a37f-56f1c8bf06d6
  modified: 2026-12-01T05:10:57.054Z
---

Người dùng (2026-12-01): các lớp SHP của KCN Sông Khoai = các bảng PostGIS DB `kcnsongkhoai` trên 14.225.11.8:5432, user postgres (mật khẩu người dùng đưa trong chat, KHÔNG ghi vào repo/file; script đọc từ biến môi trường). Chỉ đọc.

- Lô: `geogis.qhpk_kcn_amata_qhchucnangsudungdat_a` (293; `kyhieu`, `matdoxd`, `tangcao`; `dientich` lẫn ha/m²)
- Ranh: `geogis.qhpk_kcnsongkhoai1_ranhgioiquyhoach`
- Tim đường: `geogis.qhpk_kcnsongkhoai_qhgt_mangluoigiaothongduongbo_l`; mép: `..._qhgt_longduong_l`; bề rộng: `..._qhgt_matcatngang_l` (`thongso`)
- Mặt nước: `geogis.qhpk_cbkt_matnuoc_84`
- psql 9.6 có ở `C:\Program Files\PostgreSQL\9.6\bin`; psycopg2 có sẵn.

Spec dùng: docs/superpowers/specs/2026-12-01-saban-lo-glb-design.md. Liên quan [[songkhoai-quy-trinh-dung-lo]].

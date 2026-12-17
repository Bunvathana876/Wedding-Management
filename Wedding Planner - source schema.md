# wedding_plan — Designer schema transcription

Source: Wedding plan - Diagram_v1.webarchive. The saved Designer lists ten tables and contains an empty relationship array (script_contr). Key markers below reproduce visible field icons. SQL definitions and constraint rules require a structure export.

## languages

| Column | Displayed type | Key icon |
|---|---|---|
| `lang_id` | `tinyint(3) unsigned` | Yes |
| `language` | `varchar(250)` | — |
| `ordering` | `tinyint(4)` | — |
| `icon` | `varchar(100)` | — |

## shops

| Column | Displayed type | Key icon |
|---|---|---|
| `sc_id` | `int(11) unsigned` | — |
| `shop_id` | `int(10) unsigned` | Yes |
| `tel` | `varchar(200)` | — |
| `website` | `varchar(250)` | — |
| `location` | `varchar(100)` | — |
| `email` | `varchar(250)` | — |
| `shop_photo_profile` | `varchar(100)` | — |
| `shop_type_id` | `tinyint(4) unsigned` | — |
| `create_dt` | `date` | — |
| `modify_dt` | `date` | — |
| `added_by` | `int(11)` | — |

## shops_category

| Column | Displayed type | Key icon |
|---|---|---|
| `sc_id` | `smallint(5) unsigned` | Yes |
| `sc_name_en` | `varchar(200)` | — |
| `sc_name_kh` | `varchar(1600)` | — |
| `sc_photo` | `varchar(250)` | — |
| `create_dt` | `date` | — |
| `modify_dt` | `date` | — |
| `added_by` | `int(11)` | — |

## shops_detail

| Column | Displayed type | Key icon |
|---|---|---|
| `shop_id` | `int(10) unsigned` | — |
| `sdetail_id` | `bigint(20) unsigned` | Yes |
| `shop_name` | `varchar(1000)` | — |
| `breif` | `text` | — |
| `detail` | `mediumtext` | — |
| `lang_id` | `tinyint(4)` | — |
| `create_dt` | `date` | — |
| `modify_dt` | `date` | — |

## shops_photo

| Column | Displayed type | Key icon |
|---|---|---|
| `user_id` | `int(11)` | — |
| `shop_id` | `int(11)` | — |
| `photo_id` | `bigint(20) unsigned` | Yes |
| `photo_path` | `varchar(200)` | — |
| `photo_taken_dt` | `date` | — |
| `photo_state` | `tinyint(4)` | — |
| `create_dt` | `date` | — |
| `modify_dt` | `date` | — |

## shops_photo_detail

| Column | Displayed type | Key icon |
|---|---|---|
| `shop_id` | `int(11) unsigned` | — |
| `spd_id` | `bigint(20) unsigned` | Yes |
| `photo_title` | `varchar(1000)` | — |
| `spd_detail` | `varchar(1000)` | — |
| `lang_id` | `tinyint(4)` | — |

## shops_type

| Column | Displayed type | Key icon |
|---|---|---|
| `shop_type_id` | `tinyint(3) unsigned` | Yes |
| `shop_type` | `varchar(50)` | — |
| `detail` | `text` | — |
| `create_dt` | `date` | — |
| `modify_dt` | `date` | — |

## shops_video

| Column | Displayed type | Key icon |
|---|---|---|
| `user_id` | `int(11)` | — |
| `shop_id` | `int(11)` | — |
| `video_id` | `int(10) unsigned` | Yes |
| `video_title` | `varchar(250)` | — |
| `video_link` | `varchar(1000)` | — |
| `video_taken_dt` | `date` | — |
| `video_state` | `tinyint(4)` | — |
| `create_dt` | `int(11)` | — |
| `modify_dt` | `int(11)` | — |

## users

| Column | Displayed type | Key icon |
|---|---|---|
| `user_id` | `int(10) unsigned` | Yes |
| `user_name` | `varchar(50)` | — |
| `full_name` | `varchar(250)` | — |
| `tel` | `varchar(50)` | — |
| `email` | `varchar(100)` | — |
| `website` | `varchar(200)` | — |
| `address` | `text` | — |
| `user_state` | `tinyint(3) unsigned` | — |
| `ut_id` | `tinyint(3) unsigned` | — |
| `register_dt` | `date` | — |
| `last_login` | `date` | — |
| `session_code` | `varchar(100)` | — |

## users_type

| Column | Displayed type | Key icon |
|---|---|---|
| `ut_id` | `tinyint(3) unsigned` | Yes |
| `ut_name` | `varchar(50)` | — |
| `ordering` | `tinyint(4)` | — |

# Anowar Creation Online Exam Portal v2.0

## What's New & Fixed
- **Modern UI & Dark/Light Theme:** Clean glass-card layout (`portal-v2.css`) with instant Light/Dark theme toggle.
- **5-Card Collapsed Portal:** All 5 portal cards start collapsed; opening one resets and closes others with zero cross-form auto-fill.
- **Upgraded Live Exam Screen (`exam/test.html`):** Live countdown timer with urgent alert, interactive question palette, Mark-for-Review flag, tab-switch warning counter, and instant scorecard.
- **Print-Only Admit Card:** Printing from the Admit Card section prints only the hall ticket.
- **Fixed `admin-erase-history` Edge Function:** Removes the invalid `.select("id")` call on `ac_exam_answers` and deletes safely via `attempt_id`.
- **Unified SQL Migration (`supabase/sql/UNIFIED-EXAM-V2-MIGRATION.sql`):** Combines `set_number`, `exam_code`, `instructions`, RLS policies, and `service_role` grants into one clean script.

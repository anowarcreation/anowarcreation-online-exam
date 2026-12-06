-- Anowar Creation Online Exam & AI Proctoring Portal v13.0 - Complete Migration
ALTER TABLE public.ac_exams ADD COLUMN IF NOT EXISTS exam_code text;
ALTER TABLE public.ac_exams ADD COLUMN IF NOT EXISTS instructions text NOT NULL DEFAULT '';
ALTER TABLE public.ac_exams ADD COLUMN IF NOT EXISTS set_number integer NOT NULL DEFAULT 1;
ALTER TABLE public.ac_exams ADD COLUMN IF NOT EXISTS pass_percent integer NOT NULL DEFAULT 40;
ALTER TABLE public.ac_exams ADD COLUMN IF NOT EXISTS negative_mark numeric NOT NULL DEFAULT 0;
UPDATE public.ac_exams SET set_number = 1 WHERE set_number IS NULL OR set_number < 1;
CREATE INDEX IF NOT EXISTS ac_exams_subject_set_idx ON public.ac_exams (lower(subject), set_number);

ALTER TABLE public.ac_student_registry ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE public.ac_student_registry ADD COLUMN IF NOT EXISTS address text;
ALTER TABLE public.ac_student_registry ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS public.ac_notices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  category text NOT NULL DEFAULT 'General',
  body text NOT NULL,
  image_url text,
  video_url text,
  pin_ticker boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.ac_notices ADD COLUMN IF NOT EXISTS image_url text;
ALTER TABLE public.ac_notices ADD COLUMN IF NOT EXISTS video_url text;
ALTER TABLE public.ac_notices ADD COLUMN IF NOT EXISTS pin_ticker boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.ac_special_exams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  subject text NOT NULL DEFAULT 'Special Test',
  exam_code text NOT NULL,
  duration_minutes integer NOT NULL DEFAULT 30,
  show_banner boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Live Special Exam Camera Proctoring & Warning Table
CREATE TABLE IF NOT EXISTS public.ac_proctor_sessions (
  session_key text PRIMARY KEY,
  student_id text NOT NULL,
  student_name text NOT NULL,
  exam_code text NOT NULL,
  exam_title text,
  snapshot_data text,
  tab_switches integer NOT NULL DEFAULT 0,
  camera_active boolean NOT NULL DEFAULT true,
  latest_warning text,
  warning_count integer NOT NULL DEFAULT 0,
  warning_id text,
  force_submit boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'LIVE',
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.ac_exams ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ac_admin_manage_exams ON public.ac_exams;
CREATE POLICY ac_admin_manage_exams ON public.ac_exams FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.admin_profiles p WHERE p.user_id = auth.uid() AND p.role IN ('admin','exam_manager')))
WITH CHECK (EXISTS (SELECT 1 FROM public.admin_profiles p WHERE p.user_id = auth.uid() AND p.role IN ('admin','exam_manager')));

ALTER TABLE public.ac_exam_questions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ac_admin_manage_questions ON public.ac_exam_questions;
CREATE POLICY ac_admin_manage_questions ON public.ac_exam_questions FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.admin_profiles p WHERE p.user_id = auth.uid() AND p.role IN ('admin','exam_manager')))
WITH CHECK (EXISTS (SELECT 1 FROM public.admin_profiles p WHERE p.user_id = auth.uid() AND p.role IN ('admin','exam_manager')));

ALTER TABLE public.ac_exam_attempts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ac_admin_manage_attempts ON public.ac_exam_attempts;
CREATE POLICY ac_admin_manage_attempts ON public.ac_exam_attempts FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.admin_profiles p WHERE p.user_id = auth.uid() AND p.role IN ('admin','exam_manager')))
WITH CHECK (EXISTS (SELECT 1 FROM public.admin_profiles p WHERE p.user_id = auth.uid() AND p.role IN ('admin','exam_manager')));

ALTER TABLE public.ac_exam_answers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ac_admin_manage_answers ON public.ac_exam_answers;
CREATE POLICY ac_admin_manage_answers ON public.ac_exam_answers FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.admin_profiles p WHERE p.user_id = auth.uid() AND p.role IN ('admin','exam_manager')))
WITH CHECK (EXISTS (SELECT 1 FROM public.admin_profiles p WHERE p.user_id = auth.uid() AND p.role IN ('admin','exam_manager')));

ALTER TABLE public.ac_student_registry ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS admin_manage_student_registry ON public.ac_student_registry;
CREATE POLICY admin_manage_student_registry ON public.ac_student_registry FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.admin_profiles p WHERE p.user_id = auth.uid() AND p.role IN ('admin','exam_manager')))
WITH CHECK (EXISTS (SELECT 1 FROM public.admin_profiles p WHERE p.user_id = auth.uid() AND p.role IN ('admin','exam_manager')));

ALTER TABLE public.ac_notices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS public_read_notices ON public.ac_notices;
CREATE POLICY public_read_notices ON public.ac_notices FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS admin_manage_notices ON public.ac_notices;
CREATE POLICY admin_manage_notices ON public.ac_notices FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.admin_profiles p WHERE p.user_id = auth.uid() AND p.role IN ('admin','exam_manager')))
WITH CHECK (EXISTS (SELECT 1 FROM public.admin_profiles p WHERE p.user_id = auth.uid() AND p.role IN ('admin','exam_manager')));
GRANT SELECT ON TABLE public.ac_notices TO anon, authenticated;
GRANT ALL ON TABLE public.ac_notices TO authenticated;

ALTER TABLE public.ac_special_exams ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS admin_manage_special_exams ON public.ac_special_exams;
CREATE POLICY admin_manage_special_exams ON public.ac_special_exams FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.admin_profiles p WHERE p.user_id = auth.uid() AND p.role IN ('admin','exam_manager')))
WITH CHECK (EXISTS (SELECT 1 FROM public.admin_profiles p WHERE p.user_id = auth.uid() AND p.role IN ('admin','exam_manager')));
GRANT ALL ON TABLE public.ac_special_exams TO authenticated;

ALTER TABLE public.ac_proctor_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS proctor_sessions_all ON public.ac_proctor_sessions;
CREATE POLICY proctor_sessions_all ON public.ac_proctor_sessions FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
GRANT ALL ON TABLE public.ac_proctor_sessions TO anon, authenticated;

GRANT SELECT, DELETE ON TABLE public.ac_exam_answers TO service_role;
GRANT SELECT, DELETE ON TABLE public.ac_exam_attempts TO service_role;
GRANT SELECT, DELETE ON TABLE public.ac_exam_certificates TO service_role;

ALTER TABLE public.ac_student_registry ADD COLUMN IF NOT EXISTS photo_data text;

ALTER TABLE public.ac_notices ALTER COLUMN title DROP NOT NULL;
ALTER TABLE public.ac_notices ALTER COLUMN body DROP NOT NULL;

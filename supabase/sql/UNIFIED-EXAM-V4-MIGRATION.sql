-- Anowar Creation Online Exam Portal v4.0 - Complete Migration & RLS
ALTER TABLE public.ac_exams ADD COLUMN IF NOT EXISTS exam_code text;
ALTER TABLE public.ac_exams ADD COLUMN IF NOT EXISTS instructions text NOT NULL DEFAULT '';
ALTER TABLE public.ac_exams ADD COLUMN IF NOT EXISTS set_number integer NOT NULL DEFAULT 1;
ALTER TABLE public.ac_exams ADD COLUMN IF NOT EXISTS pass_percent integer NOT NULL DEFAULT 40;
ALTER TABLE public.ac_exams ADD COLUMN IF NOT EXISTS negative_mark numeric NOT NULL DEFAULT 0;
UPDATE public.ac_exams SET set_number = 1 WHERE set_number IS NULL OR set_number < 1;
CREATE INDEX IF NOT EXISTS ac_exams_subject_set_idx ON public.ac_exams (lower(subject), set_number);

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

GRANT SELECT, DELETE ON TABLE public.ac_exam_answers TO service_role;
GRANT SELECT, DELETE ON TABLE public.ac_exam_attempts TO service_role;
GRANT SELECT, DELETE ON TABLE public.ac_exam_certificates TO service_role;
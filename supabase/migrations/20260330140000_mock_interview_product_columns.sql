ALTER TABLE public.interview_history
ADD COLUMN IF NOT EXISTS overall_score INTEGER,
ADD COLUMN IF NOT EXISTS interview_role TEXT,
ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS share_token TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS interview_history_share_token_idx
ON public.interview_history (share_token)
WHERE share_token IS NOT NULL;

CREATE INDEX IF NOT EXISTS interview_history_user_role_score_created_idx
ON public.interview_history (user_id, interview_role, overall_score, created_at DESC);


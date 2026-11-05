-- REFLEX MINING: Creator Challenges foundation
-- Separate from ordinary mining missions.

CREATE TABLE public.mining_creator_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  title text NOT NULL
    CHECK (char_length(trim(title)) BETWEEN 3 AND 150),

  slug text NOT NULL UNIQUE
    CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),

  description text NOT NULL
    CHECK (char_length(trim(description)) BETWEEN 10 AND 5000),

  content_requirements text NOT NULL DEFAULT ''
    CHECK (char_length(content_requirements) <= 5000),

  reward_points integer NOT NULL
    CHECK (reward_points > 0),

  platforms text[] NOT NULL DEFAULT ARRAY[
    'youtube', 'tiktok', 'x', 'instagram', 'facebook', 'other'
  ],

  max_submissions_per_user integer NOT NULL DEFAULT 1
    CHECK (max_submissions_per_user BETWEEN 1 AND 100),

  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'archived')),

  enabled boolean NOT NULL DEFAULT true,

  starts_at timestamptz,
  ends_at timestamptz,

  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT creator_challenge_dates_valid
    CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at),

  CONSTRAINT creator_challenge_platforms_valid
    CHECK (
      cardinality(platforms) > 0
      AND array_position(platforms, NULL) IS NULL
      AND platforms <@ ARRAY[
        'youtube', 'tiktok', 'x', 'instagram', 'facebook', 'other'
      ]::text[]
    )
);

CREATE TABLE public.mining_creator_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  challenge_id uuid NOT NULL
    REFERENCES public.mining_creator_challenges(id),

  user_id uuid NOT NULL
    REFERENCES auth.users(id) ON DELETE CASCADE,

  platform text NOT NULL
    CHECK (
      platform IN ('youtube', 'tiktok', 'x', 'instagram', 'facebook', 'other')
    ),

  content_url text NOT NULL
    CHECK (
      char_length(content_url) <= 2048
      AND content_url ~* '^https://'
    ),

  content_title text
    CHECK (content_title IS NULL OR char_length(content_title) <= 200),

  notes text
    CHECK (notes IS NULL OR char_length(notes) <= 2000),

  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),

  review_reason text
    CHECK (review_reason IS NULL OR char_length(review_reason) <= 1000),

  reviewed_by uuid REFERENCES auth.users(id),
  reviewed_at timestamptz,

  submitted_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT creator_submission_review_valid
    CHECK (
      (status = 'pending' AND reviewed_by IS NULL AND reviewed_at IS NULL)
      OR
      (status IN ('approved', 'rejected')
        AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)
    ),

  CONSTRAINT creator_submission_rejection_reason
    CHECK (status <> 'rejected' OR
      (review_reason IS NOT NULL AND char_length(trim(review_reason)) > 0))
);

-- Prevent the same creator from submitting the same video URL
-- more than once for the same challenge.
CREATE UNIQUE INDEX mining_creator_submission_url_unique
  ON public.mining_creator_submissions (
    challenge_id,
    user_id,
    lower(content_url)
  )
  WHERE status <> 'rejected';

CREATE INDEX mining_creator_challenges_public_idx
  ON public.mining_creator_challenges(status, enabled, starts_at, ends_at);

CREATE INDEX mining_creator_submissions_user_idx
  ON public.mining_creator_submissions(user_id, submitted_at DESC);

CREATE INDEX mining_creator_submissions_review_idx
  ON public.mining_creator_submissions(status, submitted_at DESC);

-- All access will go through authenticated server APIs and
-- security-checked database functions.
ALTER TABLE public.mining_creator_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mining_creator_submissions ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.mining_creator_challenges IS
  'Admin-managed external content creation challenges for REFLEX Mining.';

COMMENT ON TABLE public.mining_creator_submissions IS
  'User-submitted external creator content awaiting RugReflex review.';

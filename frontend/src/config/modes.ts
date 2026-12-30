import type { AIModeConfig, AIModeKey } from '../types';

export const AI_MODES: AIModeConfig[] = [
  {
    key: 'general',
    label: 'My AI Assistant',
    shortLabel: 'Assistant',
    tagline: 'Unified personal assistant for everyday thinking, writing & planning',
    description:
      'Ask general questions, draft clear writing, organize plans, translate text, or explore any topic across your personal workspace.',
    placeholder: 'Ask Dinesh AI anything...',
    icon: 'Sparkles',
    defaultTier: 'sonnet',
    capabilities: [
      'General Q&A',
      'Research assistance',
      'Productivity & planning',
      'Writing & translation',
    ],
    suggestedTasks: [
      {
        title: 'Plan my week effectively',
        description: 'Prioritize tasks into focused daily blocks with buffer time.',
        prompt: 'Help me build a balanced weekly schedule balancing coding projects, job applications, and technical learning.',
      },
      {
        title: 'Summarize a concept simply',
        description: 'Break down a complex technical or business idea clearly.',
        prompt: 'Explain how REST APIs, webhooks, and WebSockets differ using practical everyday analogies.',
      },
      {
        title: 'Polish an email or message',
        description: 'Rewrite a rough draft to sound clear, confident, and concise.',
        prompt: 'Help me rewrite a professional follow-up message after submitting a software developer application.',
      },
      {
        title: 'Brainstorm side project ideas',
        description: 'Generate portfolio-ready full-stack project concepts.',
        prompt: 'Suggest 5 realistic full-stack portfolio projects using React, FastAPI, and SQL that stand out to hiring managers.',
      },
    ],
  },
  {
    key: 'coding',
    label: 'Coding',
    shortLabel: 'Coding',
    tagline: 'Architecture, debugging, code reviews & full-stack implementation',
    description:
      'Dedicated coding mode for PHP, Laravel, Python, FastAPI, JavaScript, React, Flutter, HTML/CSS, MySQL, and REST APIs.',
    placeholder: 'Describe a bug, paste code, or ask about architecture...',
    icon: 'Code2',
    defaultTier: 'sonnet',
    capabilities: [
      'PHP / Laravel',
      'Python / FastAPI',
      'React / JS / Flutter',
      'MySQL & REST APIs',
    ],
    suggestedTasks: [
      {
        title: 'Design a FastAPI endpoint',
        description: 'Create clean Pydantic schemas, service layer, and validation.',
        prompt: 'Design a modular FastAPI endpoint with Pydantic validation and SQLAlchemy query handling for tracking user tasks.',
      },
      {
        title: 'Debug a React state issue',
        description: 'Track down stale closures, re-renders, or async bugs.',
        prompt: 'Walk me through diagnosing and fixing infinite re-render loops caused by useEffect dependencies in React TypeScript.',
      },
      {
        title: 'Optimize a MySQL query',
        description: 'Add proper indexing, joins, and query plan reasoning.',
        prompt: 'Explain how to identify slow MySQL queries with EXPLAIN and choose composite indexes effectively.',
      },
      {
        title: 'Compare Laravel & FastAPI patterns',
        description: 'Translate concepts cleanly between backend ecosystems.',
        prompt: 'Compare Laravel Form Requests, Service Providers, and Eloquent with their FastAPI + Pydantic + SQLAlchemy equivalents.',
      },
    ],
  },
  {
    key: 'job_search',
    label: 'Job Search',
    shortLabel: 'Jobs',
    tagline: 'JD analysis, resume review, skill gaps & interview prep',
    description:
      'Analyze job descriptions against your resume, prepare for technical & behavioral interviews, and track applications accurately.',
    placeholder: 'Paste a job description, resume snippet, or interview question...',
    icon: 'Briefcase',
    defaultTier: 'sonnet',
    capabilities: [
      'JD & resume analysis',
      'Skill gap mapping',
      'Interview prep',
      'Salary & role comparison',
    ],
    externalNotice:
      'Live job listings require a configured web search provider in the backend (Phase 10). Dinesh AI will never fabricate open vacancies.',
    suggestedTasks: [
      {
        title: 'Analyze a job description',
        description: 'Extract must-have skills, keywords, and red flags.',
        prompt: 'I will paste a job description. Break down required skills, nice-to-haves, likely interview topics, and tailored resume bullet ideas.',
      },
      {
        title: 'Run a skill gap check',
        description: 'Compare your current stack to target developer roles.',
        prompt: 'Help me run a skill gap analysis for a full-stack developer role requiring React, TypeScript, Python, and SQL.',
      },
      {
        title: 'Practice a mock interview',
        description: 'Run realistic technical and behavioral Q&A rounds.',
        prompt: 'Start a structured mock interview for a Full Stack Developer position. Ask one question at a time and give concise feedback.',
      },
      {
        title: 'Evaluate an offer package',
        description: 'Compare compensation, growth, and work expectations.',
        prompt: 'Give me a checklist to compare two software engineering offers beyond base salary.',
      },
    ],
  },
  {
    key: 'linkedin',
    label: 'LinkedIn',
    shortLabel: 'LinkedIn',
    tagline: 'Profile optimization, posts, content calendars & outreach',
    description:
      'Craft stronger headlines, About sections, authentic technical posts, networking messages, and consistent weekly calendars.',
    placeholder: 'Paste your headline, draft post, or outreach goal...',
    icon: 'Linkedin',
    defaultTier: 'haiku',
    capabilities: [
      'Headline & About writing',
      'Technical posts',
      'Content calendars',
      'Networking & outreach',
    ],
    suggestedTasks: [
      {
        title: 'Rewrite my LinkedIn headline',
        description: 'Generate sharp, searchable headlines without buzzword fluff.',
        prompt: 'Give me 6 authentic LinkedIn headline options for a full-stack developer working with React, Python, Laravel, and AI integrations.',
      },
      {
        title: 'Draft a project showcase post',
        description: 'Turn a technical build into a clear, engaging story.',
        prompt: 'Draft a concise LinkedIn post sharing the architecture decisions behind building a personal multi-model AI assistant.',
      },
      {
        title: 'Create a 2-week content calendar',
        description: 'Mix build-in-public updates, tips, and career insights.',
        prompt: 'Create a practical 2-week LinkedIn posting schedule (3 posts/week) focused on software engineering and practical AI.',
      },
      {
        title: 'Write a recruiter DM',
        description: 'Send a respectful, specific outreach message.',
        prompt: 'Write a short, polite LinkedIn connection message to a hiring manager after applying for a software developer role.',
      },
    ],
  },
  {
    key: 'learning',
    label: 'Learning',
    shortLabel: 'Learning',
    tagline: 'Step-by-step lessons, study plans, challenges & quizzes',
    description:
      'Build daily learning roadmaps, master fundamentals from first principles, practice coding challenges, and test your understanding.',
    placeholder: 'What topic or skill do you want to learn today?',
    icon: 'GraduationCap',
    defaultTier: 'sonnet',
    capabilities: [
      'Daily study plans',
      'Step-by-step lessons',
      'Coding challenges',
      'Interactive quizzes',
    ],
    suggestedTasks: [
      {
        title: 'Build a 30-day learning plan',
        description: 'Structured daily milestones tailored to your pace.',
        prompt: 'Create a realistic 30-day study plan (90 minutes/day) to deepen my skills in FastAPI, SQLAlchemy, and TypeScript.',
      },
      {
        title: 'Teach with a beginner example',
        description: 'Understand a topic step by step with clean analogies.',
        prompt: 'Explain JWT authentication step by step with a beginner-friendly flow and common security mistakes to avoid.',
      },
      {
        title: 'Take a quick knowledge quiz',
        description: 'Test retention with 5 practical multiple-choice questions.',
        prompt: 'Quiz me with 5 intermediate questions on SQL indexing, transactions, and normalization. Wait for my answers before revealing solutions.',
      },
      {
        title: 'Give me a coding challenge',
        description: 'Solve a scoped exercise with optional hints.',
        prompt: 'Give me a 30-minute Python coding exercise focused on dictionaries, edge cases, and clean unit tests.',
      },
    ],
  },
  {
    key: 'image_generation',
    label: 'Image Generation',
    shortLabel: 'Images',
    tagline: 'Structured prompt engineering & configurable image API integration',
    description:
      'Craft detailed prompts, lighting/composition specs, aspect ratios, and negative prompts for external image generation providers.',
    placeholder: 'Describe the visual concept, style, mood, and aspect ratio...',
    icon: 'Image',
    defaultTier: 'haiku',
    capabilities: [
      'Prompt engineering',
      'Composition & lighting',
      'Style & camera specs',
      'Configurable external API',
    ],
    externalNotice:
      'Claude designs structured prompts and does not render images directly. External image provider integration is configured in the backend (Phase 10).',
    suggestedTasks: [
      {
        title: 'Design a product hero image prompt',
        description: 'Specify lighting, framing, palette, and negative prompts.',
        prompt: 'Write a detailed image generation prompt for a clean, minimal SaaS hero visual representing a personal AI workspace.',
      },
      {
        title: 'Create a YouTube thumbnail concept',
        description: 'High-contrast composition built for mobile readability.',
        prompt: 'Propose 3 YouTube thumbnail concepts and exact image prompts for a tutorial about building an AI assistant with Python and React.',
      },
      {
        title: 'Refine a rough prompt',
        description: 'Upgrade a short sentence into a consistent multi-parameter prompt.',
        prompt: 'Help me refine a rough image prompt into structured positive prompt, negative prompt, lighting, and aspect ratio fields.',
      },
      {
        title: 'Build a consistent visual style guide',
        description: 'Reuse recurring tokens across a brand or series.',
        prompt: 'Create a reusable visual style prompt block for minimalist flat-vector technical blog illustrations.',
      },
    ],
  },
  {
    key: 'video_generation',
    label: 'Video Generation',
    shortLabel: 'Video Gen',
    tagline: 'Prompt engineering for Runway & Kling external video pipelines',
    description:
      'Write shot-by-shot camera direction, motion cues, pacing, and provider-ready prompts prepared for Runway and Kling APIs.',
    placeholder: 'Describe the scene, subject motion, camera move, and duration...',
    icon: 'Film',
    defaultTier: 'sonnet',
    capabilities: [
      'Runway-ready prompts',
      'Kling-ready prompts',
      'Camera & motion direction',
      'Multi-shot sequences',
    ],
    externalNotice:
      'Claude does not generate video files directly. This mode crafts production-ready prompts for external providers (Runway, Kling) connected in Phase 10.',
    suggestedTasks: [
      {
        title: 'Write a Runway camera-motion prompt',
        description: 'Specify dolly, pan, lighting, and stable subject physics.',
        prompt: 'Write a 5-second Runway video prompt for a calm desk workspace reveal at sunrise with smooth dolly-in camera motion.',
      },
      {
        title: 'Build a Kling shot sequence',
        description: 'Plan 3 consecutive shots with consistent subject continuity.',
        prompt: 'Create a 3-shot prompt sequence tailored for Kling AI showing a developer sketching architecture diagrams then coding.',
      },
      {
        title: 'Prevent common AI video artifacts',
        description: 'Refine wording to avoid warping, flicker, and abrupt cuts.',
        prompt: 'List practical prompt guidelines for reducing motion flicker and hand/face distortion in AI video generators.',
      },
      {
        title: 'Convert a script into clip prompts',
        description: 'Break narration beats into timed 5–10s generation clips.',
        prompt: 'Show me how to break a 30-second product intro script into individual timed AI video clip prompts.',
      },
    ],
  },
  {
    key: 'video_editing',
    label: 'Video Editing',
    shortLabel: 'Editing',
    tagline: 'Workflows, pacing, captions, transitions & editing scripts',
    description:
      'Plan tight edits, write engaging scripts, design caption styles, map B-roll cues, and build repeatable post-production checklists.',
    placeholder: 'Share your video idea, raw footage length, or editing goal...',
    icon: 'Scissors',
    defaultTier: 'haiku',
    capabilities: [
      'Editing workflows',
      'Scripts & hooks',
      'Captions & transitions',
      'Storyboards & B-roll',
    ],
    suggestedTasks: [
      {
        title: 'Structure a 60-second short script',
        description: 'Hook, value beats, visual cues, and crisp CTA.',
        prompt: 'Write a 60-second YouTube Short/Reel script with timestamped visual/B-roll cues explaining how to pick between Haiku, Sonnet, and Opus.',
      },
      {
        title: 'Plan a YouTube editing workflow',
        description: 'From ingest and rough cut to audio polish and export.',
        prompt: 'Create a clean step-by-step video editing checklist for coding tutorials covering A-roll, screen capture, audio, and export settings.',
      },
      {
        title: 'Design readable caption rules',
        description: 'Improve pacing and accessibility for mobile viewers.',
        prompt: 'Give me practical caption styling, line-length, and timing guidelines for vertical tech videos.',
      },
      {
        title: 'Map purposeful transitions',
        description: 'Keep cuts crisp and intentional without over-editing.',
        prompt: 'Recommend clean transition types and sound design cues for transitioning between talking-head segments and code demos.',
      },
    ],
  },
  {
    key: 'animation',
    label: 'Animation',
    shortLabel: 'Animation',
    tagline: 'Concepts, storyboards, scene descriptions & Blender workflows',
    description:
      'Develop animation concepts, timing sheets, scene-by-scene storyboards, scripts, and practical Blender modeling/rendering workflows.',
    placeholder: 'Describe your animation concept, style, or Blender question...',
    icon: 'Clapperboard',
    defaultTier: 'sonnet',
    capabilities: [
      'Animation concepts',
      'Storyboards & timing',
      'Scene descriptions',
      'Blender workflows',
    ],
    suggestedTasks: [
      {
        title: 'Build a scene storyboard',
        description: 'Frame-by-frame visual beats, camera angles, and timing.',
        prompt: 'Create a 6-frame storyboard with camera framing, duration, and motion notes for a 20-second animated explainer intro.',
      },
      {
        title: 'Plan a Blender 3D scene workflow',
        description: 'Blocking, lighting, materials, camera rig, and render settings.',
        prompt: 'Outline a beginner-friendly Blender workflow for creating and rendering a minimal 3D geometric hero animation loop.',
      },
      {
        title: 'Write an animation script',
        description: 'Align dialogue/voiceover beats with clear physical action.',
        prompt: 'Write a short 30-second animated scene script focusing on visual storytelling with minimal dialogue.',
      },
      {
        title: 'Improve motion feel',
        description: 'Apply anticipation, easing, squash & stretch cleanly.',
        prompt: 'Explain how to apply easing curves and anticipation in Blender Graph Editor so simple object motion feels natural.',
      },
    ],
  },
];

export const AI_MODE_MAP: Record<AIModeKey, AIModeConfig> = AI_MODES.reduce(
  (acc, mode) => {
    acc[mode.key] = mode;
    return acc;
  },
  {} as Record<AIModeKey, AIModeConfig>
);

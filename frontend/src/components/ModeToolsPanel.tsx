import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Briefcase,
  ChevronDown,
  ChevronUp,
  GraduationCap,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import type {
  AIModeKey,
  JobApplication,
  JobStatus,
  LearningDifficulty,
  LearningProgressItem,
  LearningStatus,
} from '../types';
import {
  ApiError,
  createJobApi,
  createLearningItemApi,
  deleteJobApi,
  deleteLearningItemApi,
  fetchJobs,
  fetchLearningItems,
  generateImageApi,
  generateVideoApi,
  searchLiveJobsApi,
  updateJobApi,
  updateLearningItemApi,
} from '../lib/api';
import { cn } from '../lib/utils';

interface ModeToolsPanelProps {
  mode: AIModeKey;
  onInsertPrompt: (prompt: string) => void;
  defaultExpanded?: boolean;
}

const CODING_STACKS = [
  'PHP',
  'Laravel',
  'Python',
  'FastAPI',
  'JavaScript',
  'TypeScript',
  'React',
  'Flutter',
  'HTML/CSS',
  'MySQL',
  'REST API',
];

const CODING_TASKS = [
  'Debug an error',
  'Explain code step-by-step',
  'Design architecture',
  'Write production code',
  'Code review & security check',
];

const LINKEDIN_TASKS = [
  'Headline options',
  'About section',
  'Project showcase post',
  '2-week content calendar',
  'Networking DM',
  'Job application DM',
];

const JOB_STATUSES: JobStatus[] = ['saved', 'applied', 'interview', 'offer', 'rejected', 'withdrawn'];
const LEARNING_STATUSES: LearningStatus[] = ['not_started', 'in_progress', 'completed'];

export function ModeToolsPanel({
  mode,
  onInsertPrompt,
  defaultExpanded = false,
}: ModeToolsPanelProps) {
  const [expanded, setExpanded] = useState(
    defaultExpanded || mode === 'job_search' || mode === 'learning'
  );

  // Coding builder state
  const [codingStack, setCodingStack] = useState('FastAPI');
  const [codingTask, setCodingTask] = useState(CODING_TASKS[0]);
  const [codingDetail, setCodingDetail] = useState('');

  // LinkedIn builder state
  const [liTask, setLiTask] = useState(LINKEDIN_TASKS[0]);
  const [liContext, setLiContext] = useState('');

  // Image prompt builder state
  const [imgSubject, setImgSubject] = useState('');
  const [imgStyle, setImgStyle] = useState('Minimal editorial illustration');
  const [imgRatio, setImgRatio] = useState<'16:9' | '1:1' | '9:16' | '4:5'>('16:9');
  const [imgLighting, setImgLighting] = useState('Soft studio lighting');
  const [imgGenStatus, setImgGenStatus] = useState<string | null>(null);
  const [imgGenBusy, setImgGenBusy] = useState(false);

  // Video gen builder state
  const [vidProvider, setVidProvider] = useState<'Runway' | 'Kling'>('Runway');
  const [vidCamera, setVidCamera] = useState('Smooth slow dolly-in');
  const [vidDuration, setVidDuration] = useState('5s');
  const [vidScene, setVidScene] = useState('');
  const [vidGenStatus, setVidGenStatus] = useState<string | null>(null);
  const [vidGenBusy, setVidGenBusy] = useState(false);

  // Editing & animation builder state
  const [editFormat, setEditFormat] = useState('Vertical Short / Reel (60s)');
  const [editTask, setEditTask] = useState('Timestamped script with B-roll');
  const [editTopic, setEditTopic] = useState('');

  const [animStyle, setAnimStyle] = useState('Blender 3D Minimal Loop');
  const [animTask, setAnimTask] = useState('Storyboard (6 frames)');
  const [animIdea, setAnimIdea] = useState('');

  // General builder state
  const [genTask, setGenTask] = useState('Explain simply with examples');
  const [genTopic, setGenTopic] = useState('');

  // Job tracker state (real SQLite /api/v1/jobs)
  const [jobs, setJobs] = useState<JobApplication[]>([]);
  const [jobCompany, setJobCompany] = useState('');
  const [jobRole, setJobRole] = useState('');
  const [jobSalary, setJobSalary] = useState('');
  const [jobStatusFilter, setJobStatusFilter] = useState<JobStatus | 'all'>('all');
  const [jobSearchQuery, setJobSearchQuery] = useState('');
  const [jobSearchNotice, setJobSearchNotice] = useState<string | null>(null);
  const [jobError, setJobError] = useState<string | null>(null);

  // Learning tracker state (real SQLite /api/v1/learning)
  const [learningItems, setLearningItems] = useState<LearningProgressItem[]>([]);
  const [topicInput, setTopicInput] = useState('');
  const [categoryInput, setCategoryInput] = useState('Python');
  const [difficultyInput, setDifficultyInput] = useState<LearningDifficulty>('beginner');
  const [learningError, setLearningError] = useState<string | null>(null);

  useEffect(() => {
    setExpanded(defaultExpanded || mode === 'job_search' || mode === 'learning');
  }, [mode, defaultExpanded]);

  useEffect(() => {
    if (mode === 'job_search') {
      fetchJobs()
        .then(setJobs)
        .catch(() => {});
    } else if (mode === 'learning') {
      fetchLearningItems()
        .then(setLearningItems)
        .catch(() => {});
    }
  }, [mode]);

  const handleAddJob = async (e: FormEvent) => {
    e.preventDefault();
    if (!jobCompany.trim() || !jobRole.trim()) return;
    setJobError(null);
    try {
      const created = await createJobApi({
        company: jobCompany.trim(),
        role: jobRole.trim(),
        salaryRange: jobSalary.trim() || undefined,
        status: 'saved',
      });
      setJobs((prev) => [created, ...prev]);
      setJobCompany('');
      setJobRole('');
      setJobSalary('');
    } catch (err) {
      setJobError(err instanceof ApiError ? err.message : 'Failed to save job.');
    }
  };

  const handleJobStatusChange = async (id: string, status: JobStatus) => {
    try {
      const updated = await updateJobApi(id, { status });
      setJobs((prev) => prev.map((j) => (j.id === id ? updated : j)));
    } catch (err) {
      setJobError(err instanceof ApiError ? err.message : 'Failed to update job.');
    }
  };

  const handleDeleteJob = async (id: string) => {
    try {
      await deleteJobApi(id);
      setJobs((prev) => prev.filter((j) => j.id !== id));
    } catch (err) {
      setJobError(err instanceof ApiError ? err.message : 'Failed to delete job.');
    }
  };

  const handleLiveJobSearch = async () => {
    if (jobSearchQuery.trim().length < 2) {
      setJobSearchNotice('Enter at least 2 characters to query the live search provider.');
      return;
    }
    setJobSearchNotice(null);
    try {
      await searchLiveJobsApi(jobSearchQuery.trim());
      setJobSearchNotice('Search completed.');
    } catch (err) {
      setJobSearchNotice(
        err instanceof ApiError
          ? err.message
          : 'Live job search is unavailable. No vacancies were fabricated.'
      );
    }
  };

  const handleAddLearning = async (e: FormEvent) => {
    e.preventDefault();
    if (!topicInput.trim()) return;
    setLearningError(null);
    try {
      const created = await createLearningItemApi({
        topic: topicInput.trim(),
        category: categoryInput.trim() || 'General',
        difficulty: difficultyInput,
        status: 'in_progress',
        progressPercent: 10,
      });
      setLearningItems((prev) => [created, ...prev]);
      setTopicInput('');
    } catch (err) {
      setLearningError(err instanceof ApiError ? err.message : 'Failed to save topic.');
    }
  };

  const handleLearningUpdate = async (
    id: string,
    patch: Partial<{ status: LearningStatus; progressPercent: number }>
  ) => {
    try {
      const updated = await updateLearningItemApi(id, patch);
      setLearningItems((prev) => prev.map((i) => (i.id === id ? updated : i)));
    } catch (err) {
      setLearningError(err instanceof ApiError ? err.message : 'Failed to update progress.');
    }
  };

  const handleDeleteLearning = async (id: string) => {
    try {
      await deleteLearningItemApi(id);
      setLearningItems((prev) => prev.filter((i) => i.id !== id));
    } catch (err) {
      setLearningError(err instanceof ApiError ? err.message : 'Failed to delete topic.');
    }
  };

  const panelTitle =
    mode === 'job_search'
      ? 'Job Applications Tracker & Live Search'
      : mode === 'learning'
      ? 'Learning Progress Tracker'
      : mode === 'coding'
      ? 'Coding Prompt Builder'
      : mode === 'linkedin'
      ? 'LinkedIn Content Builder'
      : mode === 'image_generation'
      ? 'Image Prompt Builder'
      : mode === 'video_generation'
      ? 'Runway / Kling Prompt Builder'
      : mode === 'video_editing'
      ? 'Editing Workflow Builder'
      : mode === 'animation'
      ? 'Animation & Blender Builder'
      : 'Quick Productivity Builder';

  const visibleJobs = jobs.filter((j) =>
    jobStatusFilter === 'all' ? true : j.status === jobStatusFilter
  );

  return (
    <div className="rounded-2xl border border-line bg-surface overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-surface-secondary transition-colors"
      >
        <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-content-secondary">
          {mode === 'job_search' ? (
            <Briefcase className="w-3.5 h-3.5 text-accent" />
          ) : mode === 'learning' ? (
            <GraduationCap className="w-3.5 h-3.5 text-accent" />
          ) : (
            <Wand2 className="w-3.5 h-3.5 text-accent" />
          )}
          <span>{panelTitle}</span>
        </span>
        {expanded ? (
          <ChevronUp className="w-4 h-4 text-content-muted" />
        ) : (
          <ChevronDown className="w-4 h-4 text-content-muted" />
        )}
      </button>

      {expanded && (
        <div className="border-t border-line-subtle p-4 space-y-4">
          {/* CODING */}
          {mode === 'coding' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="text-xs text-content-secondary">
                  Stack / Technology
                  <select
                    value={codingStack}
                    onChange={(e) => setCodingStack(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-line bg-surface-secondary px-2.5 py-2 text-xs text-content"
                  >
                    {CODING_STACKS.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-content-secondary">
                  Task
                  <select
                    value={codingTask}
                    onChange={(e) => setCodingTask(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-line bg-surface-secondary px-2.5 py-2 text-xs text-content"
                  >
                    {CODING_TASKS.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </label>
              </div>
              <input
                type="text"
                value={codingDetail}
                onChange={(e) => setCodingDetail(e.target.value)}
                placeholder="Briefly describe the bug, feature, or endpoint..."
                className="w-full rounded-lg border border-line bg-surface-secondary px-3 py-2 text-xs text-content placeholder:text-content-muted"
              />
              <button
                type="button"
                onClick={() =>
                  onInsertPrompt(
                    `[${codingStack} · ${codingTask}]\n${codingDetail.trim() || 'Paste your code or requirements here.'}\n\nPlease explain root causes clearly, provide clean maintainable code, and note security or edge-case checks.`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Insert Prompt
              </button>
            </div>
          )}

          {/* JOB SEARCH TRACKER */}
          {mode === 'job_search' && (
            <div className="space-y-4">
              {/* Live search boundary */}
              <div className="space-y-2">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-content-muted" />
                    <input
                      type="text"
                      value={jobSearchQuery}
                      onChange={(e) => setJobSearchQuery(e.target.value)}
                      placeholder="Live job search query (requires backend web search provider)"
                      className="w-full rounded-lg border border-line bg-surface-secondary pl-8 pr-3 py-1.5 text-xs text-content placeholder:text-content-muted"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleLiveJobSearch}
                    className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-content hover:bg-surface-hover transition-colors"
                  >
                    Search Live Listings
                  </button>
                </div>
                {jobSearchNotice && (
                  <p className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-[11px] text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-300">
                    <AlertCircle className="mt-0.5 w-3.5 h-3.5 shrink-0" />
                    <span>{jobSearchNotice}</span>
                  </p>
                )}
              </div>

              {/* Add application form */}
              <form onSubmit={handleAddJob} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                <input
                  type="text"
                  required
                  value={jobCompany}
                  onChange={(e) => setJobCompany(e.target.value)}
                  placeholder="Company"
                  className="rounded-lg border border-line bg-surface-secondary px-2.5 py-1.5 text-xs text-content"
                />
                <input
                  type="text"
                  required
                  value={jobRole}
                  onChange={(e) => setJobRole(e.target.value)}
                  placeholder="Role title"
                  className="rounded-lg border border-line bg-surface-secondary px-2.5 py-1.5 text-xs text-content"
                />
                <input
                  type="text"
                  value={jobSalary}
                  onChange={(e) => setJobSalary(e.target.value)}
                  placeholder="Salary range (opt.)"
                  className="rounded-lg border border-line bg-surface-secondary px-2.5 py-1.5 text-xs text-content"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Track Job
                </button>
              </form>

              {jobError && <p className="text-xs text-red-500">{jobError}</p>}

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setJobStatusFilter('all')}
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 text-[11px]',
                    jobStatusFilter === 'all'
                      ? 'border-accent bg-accent-soft text-accent font-medium'
                      : 'border-line text-content-muted'
                  )}
                >
                  All ({jobs.length})
                </button>
                {JOB_STATUSES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setJobStatusFilter(st)}
                    className={cn(
                      'rounded-full border px-2.5 py-0.5 text-[11px] capitalize',
                      jobStatusFilter === st
                        ? 'border-accent bg-accent-soft text-accent font-medium'
                        : 'border-line text-content-muted'
                    )}
                  >
                    {st}
                  </button>
                ))}
              </div>

              {visibleJobs.length === 0 ? (
                <p className="text-xs text-content-muted">
                  No tracked applications yet. Add one above to save it in SQLite.
                </p>
              ) : (
                <div className="divide-y divide-line rounded-xl border border-line overflow-hidden">
                  {visibleJobs.map((job) => (
                    <div
                      key={job.id}
                      className="flex flex-wrap items-center justify-between gap-2 bg-surface px-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-content">
                          {job.role} · <span className="text-content-secondary">{job.company}</span>
                        </p>
                        {job.salaryRange && (
                          <p className="text-[11px] text-content-muted">{job.salaryRange}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onInsertPrompt(
                              `Help me prepare for the ${job.role} role at ${job.company}. Ask me to paste the job description and my resume for a gap analysis and likely interview questions.`
                            )
                          }
                          className="rounded border border-line px-2 py-1 text-[11px] text-content-secondary hover:bg-surface-hover"
                        >
                          Prep
                        </button>
                        <select
                          value={job.status}
                          onChange={(e) => handleJobStatusChange(job.id, e.target.value as JobStatus)}
                          className="rounded border border-line bg-surface-secondary px-2 py-1 text-[11px] capitalize text-content"
                        >
                          {JOB_STATUSES.map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleDeleteJob(job.id)}
                          className="rounded p-1 text-content-muted hover:text-red-500"
                          aria-label={`Delete ${job.company}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* LINKEDIN */}
          {mode === 'linkedin' && (
            <div className="space-y-3">
              <select
                value={liTask}
                onChange={(e) => setLiTask(e.target.value)}
                className="w-full rounded-lg border border-line bg-surface-secondary px-2.5 py-2 text-xs text-content"
              >
                {LINKEDIN_TASKS.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <input
                type="text"
                value={liContext}
                onChange={(e) => setLiContext(e.target.value)}
                placeholder="Your target role, project, or audience..."
                className="w-full rounded-lg border border-line bg-surface-secondary px-3 py-2 text-xs text-content"
              />
              <button
                type="button"
                onClick={() =>
                  onInsertPrompt(
                    `[LinkedIn · ${liTask}]\nContext: ${liContext.trim() || 'Full-stack developer focused on React, Python, Laravel, and AI integrations.'}\n\nKeep the tone authentic, concise, and free of buzzword fluff. Provide 2–3 strong options if generating headlines or DMs.`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Insert Prompt
              </button>
            </div>
          )}

          {/* LEARNING TRACKER */}
          {mode === 'learning' && (
            <div className="space-y-4">
              <form onSubmit={handleAddLearning} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                <input
                  type="text"
                  required
                  value={topicInput}
                  onChange={(e) => setTopicInput(e.target.value)}
                  placeholder="Topic (e.g., SQL Indexing)"
                  className="rounded-lg border border-line bg-surface-secondary px-2.5 py-1.5 text-xs text-content"
                />
                <input
                  type="text"
                  value={categoryInput}
                  onChange={(e) => setCategoryInput(e.target.value)}
                  placeholder="Category"
                  className="rounded-lg border border-line bg-surface-secondary px-2.5 py-1.5 text-xs text-content"
                />
                <select
                  value={difficultyInput}
                  onChange={(e) => setDifficultyInput(e.target.value as LearningDifficulty)}
                  className="rounded-lg border border-line bg-surface-secondary px-2.5 py-1.5 text-xs capitalize text-content"
                >
                  <option value="beginner">beginner</option>
                  <option value="intermediate">intermediate</option>
                  <option value="advanced">advanced</option>
                </select>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Topic
                </button>
              </form>

              {learningError && <p className="text-xs text-red-500">{learningError}</p>}

              {learningItems.length === 0 ? (
                <p className="text-xs text-content-muted">
                  No learning topics tracked yet. Add a skill above to track mastery in SQLite.
                </p>
              ) : (
                <div className="divide-y divide-line rounded-xl border border-line overflow-hidden">
                  {learningItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col gap-2 bg-surface px-3 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-content">
                          {item.topic}{' '}
                          <span className="text-[11px] font-normal text-content-muted">
                            · {item.category} · {item.difficulty}
                          </span>
                        </p>
                        <div className="mt-1 flex items-center gap-2">
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={10}
                            value={item.progressPercent}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              void handleLearningUpdate(item.id, {
                                progressPercent: val,
                                status: val === 100 ? 'completed' : val > 0 ? 'in_progress' : 'not_started',
                              });
                            }}
                            className="w-28 accent-indigo-600"
                          />
                          <span className="font-mono text-[11px] text-content-muted">
                            {item.progressPercent}%
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onInsertPrompt(
                              `Quiz me with 5 ${item.difficulty} questions on "${item.topic}" (${item.category}). Wait for my answers before grading.`
                            )
                          }
                          className="rounded border border-line px-2 py-1 text-[11px] text-content-secondary hover:bg-surface-hover"
                        >
                          Quiz
                        </button>
                        <select
                          value={item.status}
                          onChange={(e) =>
                            void handleLearningUpdate(item.id, {
                              status: e.target.value as LearningStatus,
                              progressPercent:
                                e.target.value === 'completed' ? 100 : item.progressPercent,
                            })
                          }
                          className="rounded border border-line bg-surface-secondary px-2 py-1 text-[11px] text-content"
                        >
                          {LEARNING_STATUSES.map((st) => (
                            <option key={st} value={st}>{st.replace('_', ' ')}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleDeleteLearning(item.id)}
                          className="rounded p-1 text-content-muted hover:text-red-500"
                          aria-label={`Delete ${item.topic}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* IMAGE GENERATION */}
          {mode === 'image_generation' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  value={imgStyle}
                  onChange={(e) => setImgStyle(e.target.value)}
                  placeholder="Visual style"
                  className="rounded-lg border border-line bg-surface-secondary px-2.5 py-1.5 text-xs text-content"
                />
                <input
                  type="text"
                  value={imgLighting}
                  onChange={(e) => setImgLighting(e.target.value)}
                  placeholder="Lighting / mood"
                  className="rounded-lg border border-line bg-surface-secondary px-2.5 py-1.5 text-xs text-content"
                />
                <select
                  value={imgRatio}
                  onChange={(e) => setImgRatio(e.target.value as '16:9' | '1:1' | '9:16' | '4:5')}
                  className="rounded-lg border border-line bg-surface-secondary px-2.5 py-1.5 text-xs text-content"
                >
                  <option value="16:9">16:9 (Landscape)</option>
                  <option value="1:1">1:1 (Square)</option>
                  <option value="9:16">9:16 (Vertical)</option>
                  <option value="4:5">4:5 (Social)</option>
                </select>
              </div>
              <input
                type="text"
                value={imgSubject}
                onChange={(e) => setImgSubject(e.target.value)}
                placeholder="Main subject & setting..."
                className="w-full rounded-lg border border-line bg-surface-secondary px-3 py-2 text-xs text-content"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onInsertPrompt(
                      `Design a structured image generation prompt (positive prompt, negative prompt, camera/composition, palette, aspect ratio ${imgRatio}):\n- Subject: ${imgSubject.trim() || 'Clean modern developer workspace'}\n- Style: ${imgStyle}\n- Lighting: ${imgLighting}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Build Image Prompt
                </button>
                <button
                  type="button"
                  disabled={imgGenBusy}
                  onClick={async () => {
                    setImgGenBusy(true);
                    setImgGenStatus(null);
                    try {
                      const res = await generateImageApi({
                        prompt: `${imgSubject.trim() || 'Clean modern developer workspace'}, ${imgStyle}, ${imgLighting}`,
                        aspectRatio: imgRatio,
                      });
                      setImgGenStatus(
                        res.url
                          ? `Generated (${res.provider}): ${res.url}`
                          : `${res.provider} status: ${res.status}${res.job_id ? ` (${res.job_id})` : ''}`
                      );
                    } catch (err) {
                      setImgGenStatus(
                        err instanceof ApiError ? err.message : 'External image generation failed.'
                      );
                    } finally {
                      setImgGenBusy(false);
                    }
                  }}
                  className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-content hover:bg-surface-hover disabled:opacity-50"
                >
                  {imgGenBusy ? 'Calling Provider...' : 'Send to Image API'}
                </button>
              </div>
              {imgGenStatus && (
                <p className="rounded-lg border border-line bg-surface-secondary px-3 py-2 text-[11px] text-content-secondary">
                  {imgGenStatus}
                </p>
              )}
            </div>
          )}

          {/* VIDEO GENERATION */}
          {mode === 'video_generation' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <select
                  value={vidProvider}
                  onChange={(e) => setVidProvider(e.target.value as 'Runway' | 'Kling')}
                  className="rounded-lg border border-line bg-surface-secondary px-2.5 py-1.5 text-xs text-content"
                >
                  <option value="Runway">Runway</option>
                  <option value="Kling">Kling</option>
                </select>
                <input
                  type="text"
                  value={vidCamera}
                  onChange={(e) => setVidCamera(e.target.value)}
                  placeholder="Camera movement"
                  className="rounded-lg border border-line bg-surface-secondary px-2.5 py-1.5 text-xs text-content"
                />
                <select
                  value={vidDuration}
                  onChange={(e) => setVidDuration(e.target.value)}
                  className="rounded-lg border border-line bg-surface-secondary px-2.5 py-1.5 text-xs text-content"
                >
                  <option value="5s">5 seconds</option>
                  <option value="10s">10 seconds</option>
                </select>
              </div>
              <input
                type="text"
                value={vidScene}
                onChange={(e) => setVidScene(e.target.value)}
                placeholder="Describe the subject action, scene & atmosphere..."
                className="w-full rounded-lg border border-line bg-surface-secondary px-3 py-2 text-xs text-content"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onInsertPrompt(
                      `Create a ${vidDuration} ${vidProvider}-ready video generation prompt with motion stability notes (note: for external generation, not rendered by Claude):\n- Scene: ${vidScene.trim() || 'Calm sunrise over a minimal desk setup'}\n- Camera move: ${vidCamera}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Build {vidProvider} Prompt
                </button>
                <button
                  type="button"
                  disabled={vidGenBusy}
                  onClick={async () => {
                    setVidGenBusy(true);
                    setVidGenStatus(null);
                    try {
                      const res = await generateVideoApi({
                        provider: vidProvider.toLowerCase() as 'runway' | 'kling',
                        prompt: `${vidScene.trim() || 'Calm sunrise over a minimal desk setup'}, camera: ${vidCamera}`,
                        durationSeconds: vidDuration === '10s' ? 10 : 5,
                      });
                      setVidGenStatus(
                        res.url
                          ? `Generated (${res.provider}): ${res.url}`
                          : `${res.provider} status: ${res.status}${res.job_id ? ` (task ${res.job_id})` : ''}`
                      );
                    } catch (err) {
                      setVidGenStatus(
                        err instanceof ApiError ? err.message : 'External video generation failed.'
                      );
                    } finally {
                      setVidGenBusy(false);
                    }
                  }}
                  className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-content hover:bg-surface-hover disabled:opacity-50"
                >
                  {vidGenBusy ? 'Submitting...' : `Submit to ${vidProvider}`}
                </button>
              </div>
              {vidGenStatus && (
                <p className="rounded-lg border border-line bg-surface-secondary px-3 py-2 text-[11px] text-content-secondary">
                  {vidGenStatus}
                </p>
              )}
            </div>
          )}

          {/* VIDEO EDITING */}
          {mode === 'video_editing' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={editFormat}
                  onChange={(e) => setEditFormat(e.target.value)}
                  placeholder="Video format & length"
                  className="rounded-lg border border-line bg-surface-secondary px-2.5 py-1.5 text-xs text-content"
                />
                <input
                  type="text"
                  value={editTask}
                  onChange={(e) => setEditTask(e.target.value)}
                  placeholder="Deliverable (Script, Captions, etc.)"
                  className="rounded-lg border border-line bg-surface-secondary px-2.5 py-1.5 text-xs text-content"
                />
              </div>
              <input
                type="text"
                value={editTopic}
                onChange={(e) => setEditTopic(e.target.value)}
                placeholder="Topic or footage description..."
                className="w-full rounded-lg border border-line bg-surface-secondary px-3 py-2 text-xs text-content"
              />
              <button
                type="button"
                onClick={() =>
                  onInsertPrompt(
                    `[Video Editing · ${editTask}]\nFormat: ${editFormat}\nTopic: ${editTopic.trim() || 'Coding tutorial walkthrough'}\n\nInclude [Timestamp | Visual/B-Roll | Audio/VO] structure and crisp transition/caption cues.`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Insert Prompt
              </button>
            </div>
          )}

          {/* ANIMATION */}
          {mode === 'animation' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={animStyle}
                  onChange={(e) => setAnimStyle(e.target.value)}
                  placeholder="Style (e.g., Blender 3D, 2D Explainer)"
                  className="rounded-lg border border-line bg-surface-secondary px-2.5 py-1.5 text-xs text-content"
                />
                <input
                  type="text"
                  value={animTask}
                  onChange={(e) => setAnimTask(e.target.value)}
                  placeholder="Deliverable (Storyboard, Blender steps)"
                  className="rounded-lg border border-line bg-surface-secondary px-2.5 py-1.5 text-xs text-content"
                />
              </div>
              <input
                type="text"
                value={animIdea}
                onChange={(e) => setAnimIdea(e.target.value)}
                placeholder="Describe your animation idea or scene..."
                className="w-full rounded-lg border border-line bg-surface-secondary px-3 py-2 text-xs text-content"
              />
              <button
                type="button"
                onClick={() =>
                  onInsertPrompt(
                    `[Animation · ${animTask}]\nStyle: ${animStyle}\nConcept: ${animIdea.trim() || 'Minimal geometric AI logo reveal loop'}\n\nInclude timing beats, camera framing, motion principles, and Blender workflow steps where applicable.`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Insert Prompt
              </button>
            </div>
          )}

          {/* GENERAL */}
          {mode === 'general' && (
            <div className="space-y-3">
              <select
                value={genTask}
                onChange={(e) => setGenTask(e.target.value)}
                className="w-full rounded-lg border border-line bg-surface-secondary px-2.5 py-2 text-xs text-content"
              >
                <option>Explain simply with examples</option>
                <option>Build a focused daily action plan</option>
                <option>Research brief with pros & cons</option>
                <option>Rewrite clearly & concisely</option>
                <option>Translate naturally</option>
              </select>
              <input
                type="text"
                value={genTopic}
                onChange={(e) => setGenTopic(e.target.value)}
                placeholder="Enter your topic, text, or goal..."
                className="w-full rounded-lg border border-line bg-surface-secondary px-3 py-2 text-xs text-content"
              />
              <button
                type="button"
                onClick={() =>
                  onInsertPrompt(`[${genTask}]\n${genTopic.trim() || 'Describe your question here.'}`)
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Insert Prompt
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

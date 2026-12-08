import React, { useEffect, useMemo, useState } from 'react';
import roadmapRaw from '../../../project-data/roadmap.json?raw';
import progressRaw from '../../../project-data/progress.json?raw';
import './DevelopmentCenter.css';

type Status =
  | 'NOT_STARTED'
  | 'IN_PROGRESS'
  | 'PARTIAL'
  | 'IMPLEMENTED'
  | 'TESTED'
  | 'COMPLETED';

type Verification = 'NOT_ASSESSED' | 'PASSED' | 'FAILED';

type TaskRecord = {
  status: Status;
  verification: Verification;
  notes: string;
};

type ProgressFile = {
  version: number;
  tasks: Record<string, TaskRecord>;
};

type RoadmapNode = {
  id: string;
  title: string;
  number?: number;
  task?: boolean;
  children?: RoadmapNode[];
};

const roadmap = JSON.parse(roadmapRaw) as {
  title: string;
  aspects: RoadmapNode[];
};

const initialProgress = JSON.parse(progressRaw) as ProgressFile;
const STORAGE_VERSION_KEY = 'piano-engraver-development-progress-sync-v1';

const STORAGE_KEY = 'piano-engraver-development-progress-v1';

const statusOptions: { value: Status; label: string }[] = [
  { value: 'NOT_STARTED', label: 'Not started' },
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'PARTIAL', label: 'Partially implemented' },
  { value: 'IMPLEMENTED', label: 'Implemented' },
  { value: 'TESTED', label: 'Tested' },
  { value: 'COMPLETED', label: 'Completed' },
];

const verificationOptions: { value: Verification; label: string }[] = [
  { value: 'NOT_ASSESSED', label: 'Not assessed' },
  { value: 'PASSED', label: 'Passed' },
  { value: 'FAILED', label: 'Failed' },
];

const statusWeight: Record<Status, number> = {
  NOT_STARTED: 0,
  IN_PROGRESS: 20,
  PARTIAL: 45,
  IMPLEMENTED: 70,
  TESTED: 90,
  COMPLETED: 100,
};

function loadProgress(): ProgressFile {
  try {
    const fileStamp = String((initialProgress as any).updatedAt ?? initialProgress.version ?? 1);
    const savedStamp = localStorage.getItem(STORAGE_VERSION_KEY);
    if (savedStamp !== fileStamp) {
      localStorage.setItem(STORAGE_VERSION_KEY, fileStamp);
      localStorage.removeItem(STORAGE_KEY);
      return structuredClone(initialProgress);
    }
  } catch {
    // ignore storage errors
  }
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as ProgressFile;
      const tasks = { ...initialProgress.tasks, ...parsed.tasks };

      // These project-file updates must override older browser records.
      const updatedProjectTasks = [
        'A2.1.1', 'A2.1.2', 'A2.1.3',
        'A4.1.1',
        'A2.2.1', 'A2.2.2', 'A2.2.3',
        'A2.3.1', 'A2.3.2', 'A2.3.3',
        'A2.4.1', 'A2.4.2', 'A2.4.3',
        'A2.5.1', 'A2.5.2', 'A2.5.3',
        'A3.1.1', 'A3.1.2', 'A3.1.3',
        'A3.2.1', 'A3.2.2', 'A3.2.3',
        'A3.3.1', 'A3.3.2', 'A3.3.3',
        'A3.4.1',
        'A3.4.2',
      ];

      for (const id of updatedProjectTasks) {
        if (initialProgress.tasks[id]) {
          tasks[id] = initialProgress.tasks[id];
        }
      }

      return {
        version: 1,
        tasks,
      };
    }
  } catch {
    // Use the supplied project progress file if local data is invalid.
  }
  return initialProgress;
}

function getMetrics(
  node: RoadmapNode,
  tasks: Record<string, TaskRecord>,
): { count: number; implementation: number; verified: number; passed: number } {
  if (node.task) {
    const task = tasks[node.id] ?? initialProgress.tasks[node.id];
    const implementation = statusWeight[task?.status ?? 'NOT_STARTED'];
    const verified =
      (task?.verification === 'PASSED' &&
        (task.status === 'TESTED' || task.status === 'COMPLETED'))
        ? 100
        : 0;

    return {
      count: 1,
      implementation,
      verified,
      passed: verified === 100 ? 1 : 0,
    };
  }

  const children = node.children ?? [];
  const metrics = children.map((child) => getMetrics(child, tasks));
  const count = metrics.reduce((sum, item) => sum + item.count, 0);

  return {
    count,
    implementation: count
      ? metrics.reduce((sum, item) => sum + item.implementation * item.count, 0) / count
      : 0,
    verified: count
      ? metrics.reduce((sum, item) => sum + item.verified * item.count, 0) / count
      : 0,
    passed: metrics.reduce((sum, item) => sum + item.passed, 0),
  };
}

function filterTree(node: RoadmapNode, query: string): RoadmapNode | null {
  if (!query) return node;
  const children = (node.children ?? [])
    .map((child) => filterTree(child, query))
    .filter((child): child is RoadmapNode => child !== null);

  if (node.title.toLowerCase().includes(query) || node.id.toLowerCase().includes(query)) {
    return node;
  }

  return children.length ? { ...node, children } : null;
}

function findNode(nodes: RoadmapNode[], id: string): RoadmapNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    const found = findNode(node.children ?? [], id);
    if (found) return found;
  }
  return null;
}

function ProgressBar({ value }: { value: number }) {
  return (
    <div className="dev-progress-track">
      <div className="dev-progress-fill" style={{ width: `${value}%` }} />
    </div>
  );
}

function TreeNode({
  node,
  tasks,
  expanded,
  toggle,
  selected,
  select,
  depth = 0,
}: {
  node: RoadmapNode;
  tasks: Record<string, TaskRecord>;
  expanded: Record<string, boolean>;
  toggle: (id: string) => void;
  selected: string;
  select: (id: string) => void;
  depth?: number;
}) {
  const isTask = Boolean(node.task);
  const hasChildren = Boolean(node.children?.length);
  const isOpen = expanded[node.id] ?? depth === 0;
  const metrics = getMetrics(node, tasks);
  const task = isTask
    ? tasks[node.id] ?? initialProgress.tasks[node.id]
    : undefined;

  return (
    <div className="dev-tree-node">
      <div
        className={`dev-tree-row ${selected === node.id ? 'selected' : ''} ${isTask ? 'task-row' : ''}`}
        style={{ paddingLeft: `${12 + depth * 19}px` }}
      >
        <button
          className="dev-tree-main"
          type="button"
          onClick={() => isTask ? select(node.id) : toggle(node.id)}
        >
          <span className="dev-tree-arrow">
            {hasChildren ? (isOpen ? '▾' : '▸') : isTask ? '◦' : '·'}
          </span>
          <span className="dev-tree-id">{node.id}</span>
          <span className="dev-tree-title">{node.title}</span>
        </button>

        {isTask && (
          <span className={`dev-status-dot status-${task?.status.toLowerCase()}`} />
        )}

        <span className="dev-tree-percent">
          {metrics.implementation.toFixed(0)}%
        </span>
      </div>

      {!isTask && hasChildren && isOpen && (
        <div className="dev-tree-children">
          {node.children!.map((child) => (
            <TreeNode
              key={child.id}
              node={child}
              tasks={tasks}
              expanded={expanded}
              toggle={toggle}
              selected={selected}
              select={select}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function DevelopmentCenter({ onBack }: { onBack: () => void }) {
  const [progress, setProgress] = useState<ProgressFile>(loadProgress);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [activeTab, setActiveTab] = useState<'roadmap' | 'dashboard'>('roadmap');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Keep the current session usable if storage is unavailable.
    }
  }, [progress]);

  const allTasks = useMemo(() => {
    const currentTasks: TaskRecord[] = [];

    const collect = (nodes: RoadmapNode[]) => {
      for (const node of nodes) {
        if (node.task) {
          const record =
            progress.tasks[node.id] ?? initialProgress.tasks[node.id];
          if (record) currentTasks.push(record);
        }
        if (node.children) collect(node.children);
      }
    };

    collect(roadmap.aspects);
    return currentTasks;
  }, [progress]);

  const totalTasks = allTasks.length;
  const overallImplementation = totalTasks
    ? allTasks.reduce((sum, task) => sum + statusWeight[task.status], 0) / totalTasks
    : 0;
  const verifiedCount = allTasks.filter(
    (task) =>
      task.verification === 'PASSED' &&
      (task.status === 'TESTED' || task.status === 'COMPLETED'),
  ).length;
  const verifiedPercentage = totalTasks ? (verifiedCount / totalTasks) * 100 : 0;
  const completedCount = allTasks.filter((task) => task.status === 'COMPLETED').length;
  const inProgressCount = allTasks.filter(
    (task) => task.status === 'IN_PROGRESS' || task.status === 'PARTIAL',
  ).length;

  const filteredAspects = useMemo(
    () =>
      roadmap.aspects
        .map((node) => filterTree(node, search.trim().toLowerCase()))
        .filter((node): node is RoadmapNode => node !== null),
    [search],
  );

  const selectedNode = selectedId
    ? findNode(roadmap.aspects, selectedId)
    : null;
  const selectedTask = selectedId
    ? progress.tasks[selectedId] ?? initialProgress.tasks[selectedId]
    : null;

  const updateTask = (field: keyof TaskRecord, value: string) => {
    if (!selectedId) return;
    setProgress((previous) => ({
      ...previous,
      tasks: {
        ...previous.tasks,
        [selectedId]: {
          ...(previous.tasks[selectedId] ?? initialProgress.tasks[selectedId]),
          [field]: value,
        },
      },
    }));
  };

  const toggleNode = (id: string) => {
    setExpanded((previous) => ({ ...previous, [id]: !(previous[id] ?? true) }));
  };

  const exportProgress = () => {
    const content = JSON.stringify(progress, null, 2);
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'piano-engraver-progress.json';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="development-center">
      <header className="dev-header">
        <div className="dev-brand">
          <div className="dev-logo">♫</div>
          <div>
            <div className="dev-heading">Development Center</div>
            <div className="dev-subtitle">Piano Engraver · Project roadmap and progress</div>
          </div>
        </div>
        <div className="dev-header-actions">
          <button type="button" className="dev-button secondary" onClick={exportProgress}>
            Export progress
          </button>
          <button type="button" className="dev-button primary" onClick={onBack}>
            ← Return to editor
          </button>
        </div>
      </header>

      <main className="dev-content">
        <section className="dev-welcome">
          <div>
            <div className="dev-eyebrow">MASTER PROJECT ROADMAP</div>
            <h1>Build Piano Engraver</h1>
            <p>Explore the complete development plan and record verified progress as features are built.</p>
          </div>
          <div className="dev-total">
            <strong>{roadmap.aspects.length}</strong>
            <span>development aspects</span>
          </div>
        </section>

        <section className="dev-stats">
          <article className="dev-stat-card">
            <span>Implementation progress</span>
            <strong>{overallImplementation.toFixed(1)}%</strong>
            <ProgressBar value={overallImplementation} />
            <small>Based on recorded task statuses</small>
          </article>
          <article className="dev-stat-card">
            <span>Verified progress</span>
            <strong>{verifiedPercentage.toFixed(1)}%</strong>
            <ProgressBar value={verifiedPercentage} />
            <small>{verifiedCount} of {totalTasks} tasks passed verification</small>
          </article>
          <article className="dev-stat-card">
            <span>Completed tasks</span>
            <strong>{completedCount}</strong>
            <small>Tasks explicitly marked completed</small>
          </article>
          <article className="dev-stat-card">
            <span>In progress</span>
            <strong>{inProgressCount}</strong>
            <small>In progress or partially implemented</small>
          </article>
        </section>

        <nav className="dev-tabs">
          <button
            type="button"
            className={activeTab === 'roadmap' ? 'active' : ''}
            onClick={() => setActiveTab('roadmap')}
          >
            Roadmap explorer
          </button>
          <button
            type="button"
            className={activeTab === 'dashboard' ? 'active' : ''}
            onClick={() => setActiveTab('dashboard')}
          >
            Aspect dashboard
          </button>
        </nav>

        {activeTab === 'roadmap' ? (
          <div className="dev-workspace">
            <section className="dev-tree-panel">
              <div className="dev-panel-heading">
                <div>
                  <h2>Development roadmap</h2>
                  <p>Expand an aspect to explore its topics and tasks.</p>
                </div>
                <span>{filteredAspects.length} / 22</span>
              </div>

              <div
                role="group"
                aria-label="Roadmap Filter and Tree Controls"
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 8px',
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '6px',
                  marginBottom: '8px',
                }}
              >
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Filter &amp; Tree
                </span>
                <input
                  className="dev-search"
                  style={{ flex: '1 1 180px', marginBottom: 0 }}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search aspects, topics or tasks..."
                />
                {search && (
                  <button
                    type="button"
                    className="dev-button secondary"
                    onClick={() => setSearch('')}
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  className="dev-button secondary"
                  onClick={() => setExpanded({})}
                >
                  Collapse all
                </button>
              </div>

              <div className="dev-tree-legend">
                <span>Hierarchy</span>
                <span>Implementation</span>
              </div>

              <div className="dev-tree">
                {filteredAspects.map((aspect) => (
                  <TreeNode
                    key={aspect.id}
                    node={aspect}
                    tasks={progress.tasks}
                    expanded={expanded}
                    toggle={toggleNode}
                    selected={selectedId}
                    select={setSelectedId}
                  />
                ))}
                {!filteredAspects.length && (
                  <p className="dev-empty">No matching roadmap items.</p>
                )}
              </div>
            </section>

            <aside className="dev-detail-panel">
              <h2>Task details</h2>
              {selectedNode && selectedTask ? (
                <>
                  <div className="dev-detail-id">{selectedNode.id}</div>
                  <h3>{selectedNode.title}</h3>
                  <p className="dev-detail-help">
                    Record the actual implementation and verification state of this task.
                  </p>

                  <div
                    role="group"
                    aria-label="Task Status and Verification"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                      padding: '8px',
                      background: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderRadius: '6px',
                      marginBottom: '8px',
                    }}
                  >
                    <span style={{ fontSize: '11px', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Status &amp; Verification
                    </span>
                    <label htmlFor="dev-status">Implementation status</label>
                    <select
                      id="dev-status"
                      value={selectedTask.status}
                      onChange={(event) => updateTask('status', event.target.value)}
                    >
                      {statusOptions.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>

                    <label htmlFor="dev-verification">Verification result</label>
                    <select
                      id="dev-verification"
                      value={selectedTask.verification}
                      onChange={(event) => updateTask('verification', event.target.value)}
                    >
                      {verificationOptions.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </div>

                  <div
                    role="group"
                    aria-label="Implementation Notes"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                      padding: '8px',
                      background: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderRadius: '6px',
                    }}
                  >
                    <span style={{ fontSize: '11px', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Notes
                    </span>
                    <label htmlFor="dev-notes">Implementation notes</label>
                    <textarea
                      id="dev-notes"
                      rows={6}
                      value={selectedTask.notes}
                      onChange={(event) => updateTask('notes', event.target.value)}
                      placeholder="Record what was implemented, tested, or still needs work..."
                    />
                  </div>

                  <div className="dev-verification-rule">
                    Verified progress counts only when the task is marked Tested or Completed
                    and its verification result is Passed.
                  </div>
                </>
              ) : (
                <div className="dev-select-prompt">
                  <span>↖</span>
                  <strong>Select an individual task</strong>
                  <p>Choose a task in the roadmap tree to update its status, verification and notes.</p>
                </div>
              )}
            </aside>
          </div>
        ) : (
          <section className="dev-aspect-grid">
            {roadmap.aspects.map((aspect) => {
              const metrics = getMetrics(aspect, progress.tasks);
              return (
                <article className="dev-aspect-card" key={aspect.id}>
                  <div className="dev-aspect-title">
                    <span>{aspect.id}</span>
                    <strong>{aspect.title}</strong>
                  </div>
                  <div className="dev-aspect-numbers">
                    <strong>{metrics.implementation.toFixed(0)}%</strong>
                    <span>{metrics.passed}/{metrics.count} verified tasks</span>
                  </div>
                  <ProgressBar value={metrics.implementation} />
                  <div className="dev-aspect-foot">
                    <span>{metrics.count} tracked tasks</span>
                    <span>{metrics.verified.toFixed(0)}% verified</span>
                  </div>
                  <button
                    type="button"
                    className="dev-open-aspect"
                    onClick={() => {
                      setActiveTab('roadmap');
                      setSelectedId('');
                      setSearch('');
                      setExpanded((previous) => ({ ...previous, [aspect.id]: true }));
                    }}
                  >
                    Explore aspect →
                  </button>
                </article>
              );
            })}
          </section>
        )}

        <footer className="dev-footer">
          <span>Progress is saved automatically on this device.</span>
          <span>Export a progress file to carry updates between devices.</span>
        </footer>
      </main>
    </div>
  );
}

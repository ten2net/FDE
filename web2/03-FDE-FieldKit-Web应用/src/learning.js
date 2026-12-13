export const LEARNING_DATA_VERSION = 1;

export function migratePracticeHistory(value) {
  if (!Array.isArray(value)) return [];
  return value.map(item => ({
    ...item,
    stage: item.stage || null,
    dimensions: item.dimensions || null,
  }));
}

export function createLearningBackup({ saved, visited, history, review, project }) {
  return {
    schemaVersion: LEARNING_DATA_VERSION,
    exportedAt: new Date().toISOString(),
    saved: [...saved],
    visited,
    history: migratePracticeHistory(history),
    review,
    project,
  };
}

export function downloadLearningBackup(backup) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `fde-fieldkit-learning-v${backup.schemaVersion}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

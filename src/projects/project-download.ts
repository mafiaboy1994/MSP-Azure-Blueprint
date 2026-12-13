import type { Project } from './project';
import { serializeProject } from './project-file';

export function downloadProjectFile(
  name: string,
  suffix: string,
  data: string,
  type: string,
): void {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 64)
    .replace(/^-|-$/g, '');
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = (slug || 'blueprint-project') + suffix;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export function downloadProject(project: Project): void {
  downloadProjectFile(
    project.metadata.name,
    '.json',
    serializeProject(project),
    'application/json',
  );
}

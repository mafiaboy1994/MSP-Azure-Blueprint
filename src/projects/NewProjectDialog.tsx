import { useId, useState } from 'react';
import {
  openProject,
  ProjectDetailsForm,
  ProjectDialog,
} from './project-controls';
import { projectRepository } from './project-repository';
import { createStarterProject, starterProfiles } from './starters';
import type { StarterProfile } from './starters';

export function NewProjectDialog({ onCancel }: { onCancel: () => void }) {
  const [profile, setProfile] = useState<StarterProfile>('blank');
  const hint = useId();
  return (
    <ProjectDialog title="New project">
      <ProjectDetailsForm
        submitLabel="Create project"
        onCancel={onCancel}
        onSave={async (details) => {
          const saved = await projectRepository.add(
            createStarterProject(profile, details),
          );
          onCancel();
          openProject(saved);
        }}
      >
        <fieldset className="starter-choices">
          <legend>Starting point</legend>
          {(
            Object.entries(starterProfiles) as [
              StarterProfile,
              (typeof starterProfiles)[StarterProfile],
            ][]
          ).map(([key, profileDetails]) => (
            <label className="starter-option" key={key}>
              <input
                type="radio"
                name="starter"
                value={key}
                checked={profile === key}
                aria-labelledby={hint + key + '-title'}
                aria-describedby={hint + key}
                data-initial-focus={profile === key ? true : undefined}
                onChange={() => setProfile(key)}
              />
              <strong id={hint + key + '-title'}>{profileDetails.title}</strong>
              <small id={hint + key} className="project-muted">
                {profileDetails.description}
              </small>
            </label>
          ))}
        </fieldset>
      </ProjectDetailsForm>
    </ProjectDialog>
  );
}

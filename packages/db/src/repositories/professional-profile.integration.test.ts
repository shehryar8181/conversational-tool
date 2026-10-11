import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import '../load-root-env.js';

import type { DatabaseHandle } from '../client/connection.js';
import { createId } from '../lib/identifiers.js';
import { ensureMigratedTestDatabase, truncateAllTables } from '../testing/test-database.js';
import { ProfessionalProfileRepository } from './professional-profile-repository.js';
import { UsersRepository } from './users-repository.js';

describe('professional profile repository', () => {
  let handle: DatabaseHandle;

  beforeAll(async () => {
    const setup = await ensureMigratedTestDatabase();
    handle = setup.handle;
  }, 120_000);

  afterAll(async () => {
    await handle?.close();
  });

  beforeEach(async () => {
    await truncateAllTables(handle);
  }, 60_000);

  it('creates and retrieves a profile for the owner', async () => {
    const users = new UsersRepository(handle.db);
    const profiles = new ProfessionalProfileRepository(handle.db);
    const user = await users.create({ email: `profile-${createId()}@example.com` });

    const created = await profiles.upsertForOwner(user.id, {
      professionalSummary: 'Full-stack engineer focused on realtime systems.',
      currentRole: 'Senior Engineer',
      industry: 'Developer tools',
      skills: ['TypeScript', 'PostgreSQL'],
      projects: [{ title: 'Realtime bridge', description: 'Built desktop↔API audio relay.' }],
      achievements: ['Reduced capture latency under 200ms'],
      education: 'BSc Computer Science',
      goals: 'Clearer interview answers',
      personalizationEnabled: false,
    });

    expect(created.userId).toBe(user.id);
    expect(created.personalizationEnabled).toBe(false);
    expect(created.skills).toEqual(['TypeScript', 'PostgreSQL']);
    expect(await profiles.findByOwner(user.id)).toMatchObject({
      id: created.id,
      currentRole: 'Senior Engineer',
    });
  });

  it('preserves multilingual Unicode text', async () => {
    const users = new UsersRepository(handle.db);
    const profiles = new ProfessionalProfileRepository(handle.db);
    const user = await users.create({ email: `unicode-${createId()}@example.com` });

    const created = await profiles.upsertForOwner(user.id, {
      professionalSummary: 'مهندس برمجيات — systèmes temps réel',
      skills: ['日本語', 'اردو'],
    });

    expect(created.professionalSummary).toContain('مهندس');
    expect(created.skills).toEqual(['日本語', 'اردو']);
  });

  it('updates fields without creating duplicates', async () => {
    const users = new UsersRepository(handle.db);
    const profiles = new ProfessionalProfileRepository(handle.db);
    const user = await users.create({ email: `upsert-${createId()}@example.com` });

    const first = await profiles.upsertForOwner(user.id, {
      currentRole: 'Engineer',
      personalizationEnabled: false,
    });
    const second = await profiles.upsertForOwner(user.id, {
      currentRole: 'Staff Engineer',
      personalizationEnabled: true,
    });

    expect(second.id).toBe(first.id);
    expect(second.currentRole).toBe('Staff Engineer');
    expect(second.personalizationEnabled).toBe(true);
  });

  it('defaults personalization to off and scopes by owner', async () => {
    const users = new UsersRepository(handle.db);
    const profiles = new ProfessionalProfileRepository(handle.db);
    const owner = await users.create({ email: `owner-${createId()}@example.com` });
    const other = await users.create({ email: `other-${createId()}@example.com` });

    await profiles.upsertForOwner(owner.id, { currentRole: 'Owner role' });
    expect(await profiles.findByOwner(other.id)).toBeNull();
    expect((await profiles.findByOwner(owner.id))?.personalizationEnabled).toBe(false);
  });

  it('deletes the owner profile and stops returning it', async () => {
    const users = new UsersRepository(handle.db);
    const profiles = new ProfessionalProfileRepository(handle.db);
    const user = await users.create({ email: `delete-${createId()}@example.com` });

    await profiles.upsertForOwner(user.id, { currentRole: 'Temp' });
    expect(await profiles.deleteForOwner(user.id)).toBe(true);
    expect(await profiles.findByOwner(user.id)).toBeNull();
    expect(await profiles.deleteForOwner(user.id)).toBe(false);
  });

  it('clears optional text fields when null is provided', async () => {
    const users = new UsersRepository(handle.db);
    const profiles = new ProfessionalProfileRepository(handle.db);
    const user = await users.create({ email: `clear-${createId()}@example.com` });

    await profiles.upsertForOwner(user.id, {
      professionalSummary: 'Keep me briefly',
      currentRole: 'Engineer',
    });
    const cleared = await profiles.upsertForOwner(user.id, {
      professionalSummary: null,
      currentRole: null,
    });
    expect(cleared.professionalSummary).toBeNull();
    expect(cleared.currentRole).toBeNull();
  });
});

// Real client-side Google Workspace API helpers using the in-memory OAuth access token

const requireToken = (token: string | null): string => {
  if (!token) {
    throw new Error(
      'Token akses Google Workspace belum tersedia. Silakan masuk ulang dengan akun Google untuk memberikan izin akses.',
    );
  }
  return token;
};

// ---------------- Google Drive v3 ----------------
export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
  size?: string;
  parents?: string[];
}

export async function listDriveFiles(token: string | null, folderId?: string): Promise<DriveFileItem[]> {
  const accessToken = requireToken(token);
  const qParts = ['trashed = false'];
  if (folderId) {
    qParts.push(`'${folderId}' in parents`);
  }
  const params = new URLSearchParams({
    q: qParts.join(' and '),
    pageSize: '50',
    fields: 'files(id,name,mimeType,modifiedTime,webViewLink,size,parents)',
    orderBy: 'folder,modifiedTime desc',
  });
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Google Drive API (${res.status}): ${err}`);
  }
  const data = (await res.json()) as { files?: DriveFileItem[] };
  return data.files ?? [];
}

export async function createDriveFolder(
  token: string | null,
  name: string,
  parentId?: string,
): Promise<DriveFileItem> {
  const accessToken = requireToken(token);
  const metadata: Record<string, unknown> = {
    name,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) metadata.parents = [parentId];
  const res = await fetch('https://www.googleapis.com/drive/v3/files?fields=id,name,mimeType,webViewLink', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(metadata),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gagal membuat folder Drive (${res.status}): ${err}`);
  }
  return (await res.json()) as DriveFileItem;
}

export async function ensureSchoolDriveStructure(
  token: string | null,
  academicYear: string,
  semester: string,
): Promise<{ rootFolderId: string; semesterFolderId: string; subFolders: Record<string, string> }> {
  const accessToken = requireToken(token);
  const findOrCreate = async (folderName: string, parentId?: string): Promise<string> => {
    const qParts = [
      `name = '${folderName.replace(/'/g, "\\'")}'`,
      "mimeType = 'application/vnd.google-apps.folder'",
      'trashed = false',
    ];
    if (parentId) qParts.push(`'${parentId}' in parents`);
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(qParts.join(' and '))}&fields=files(id,name)`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!res.ok) throw new Error(`Gagal memeriksa folder Drive (${res.status}).`);
    const data = (await res.json()) as { files?: Array<{ id: string }> };
    if (data.files && data.files.length > 0) return data.files[0].id;
    const created = await createDriveFolder(accessToken, folderName, parentId);
    return created.id;
  };

  const rootFolderId = await findOrCreate('AL IKHLASH ACADEMIC SYSTEM');
  const yearFolderId = await findOrCreate(academicYear, rootFolderId);
  const semesterFolderId = await findOrCreate(`Semester ${semester}`, yearFolderId);
  const fields = ['Akademik', 'Tahfiz', 'Metode Ummi', 'Diniyah', 'Laporan Guru'];
  const subFolders: Record<string, string> = {};
  for (const field of fields) {
    subFolders[field] = await findOrCreate(field, semesterFolderId);
  }
  return { rootFolderId, semesterFolderId, subFolders };
}

export async function uploadFileToDrive(
  token: string | null,
  file: File,
  parentId?: string,
): Promise<DriveFileItem> {
  const accessToken = requireToken(token);
  const metadata: Record<string, unknown> = {
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
  };
  if (parentId) metadata.parents = [parentId];

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', file);

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink,size',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
    },
  );
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gagal mengunggah ke Drive (${res.status}): ${err}`);
  }
  return (await res.json()) as DriveFileItem;
}

export async function deleteDriveFile(token: string | null, fileId: string): Promise<void> {
  const accessToken = requireToken(token);
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gagal menghapus file Drive (${res.status}): ${err}`);
  }
}

export async function ensureBackupDriveFolder(
  token: string | null,
): Promise<{ rootFolderId: string; backupFolderId: string }> {
  const accessToken = requireToken(token);
  const findOrCreate = async (folderName: string, parentId?: string): Promise<string> => {
    const qParts = [
      `name = '${folderName.replace(/'/g, "\\'")}'`,
      "mimeType = 'application/vnd.google-apps.folder'",
      'trashed = false',
    ];
    if (parentId) qParts.push(`'${parentId}' in parents`);
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(qParts.join(' and '))}&fields=files(id,name)`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!res.ok) throw new Error(`Gagal memeriksa folder backup Drive (${res.status}).`);
    const data = (await res.json()) as { files?: Array<{ id: string }> };
    if (data.files && data.files.length > 0) return data.files[0].id;
    const created = await createDriveFolder(accessToken, folderName, parentId);
    return created.id;
  };

  const rootFolderId = await findOrCreate('AL IKHLASH ACADEMIC SYSTEM');
  const backupFolderId = await findOrCreate('Backups Database', rootFolderId);
  return { rootFolderId, backupFolderId };
}

export async function uploadDatabaseBackupToDrive(
  token: string | null,
  fileName: string,
  jsonContent: string,
): Promise<DriveFileItem> {
  const accessToken = requireToken(token);
  const { backupFolderId } = await ensureBackupDriveFolder(accessToken);
  const safeName = fileName.endsWith('.json') ? fileName : `${fileName}.json`;
  const file = new File([jsonContent], safeName, { type: 'application/json' });
  return uploadFileToDrive(accessToken, file, backupFolderId);
}

export async function listDatabaseBackupsFromDrive(
  token: string | null,
): Promise<DriveFileItem[]> {
  const accessToken = requireToken(token);
  const { backupFolderId } = await ensureBackupDriveFolder(accessToken);
  const files = await listDriveFiles(accessToken, backupFolderId);
  return files.filter(
    (f) => f.mimeType === 'application/json' || f.name.toLowerCase().endsWith('.json'),
  );
}

export async function downloadDriveFileText(
  token: string | null,
  fileId: string,
): Promise<string> {
  const accessToken = requireToken(token);
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gagal mengunduh backup dari Google Drive (${res.status}): ${err}`);
  }
  return res.text();
}

// ---------------- Google Calendar v3 ----------------
export interface GCalendarEvent {
  id: string;
  summary: string;
  description?: string;
  location?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  htmlLink?: string;
}

export async function listGoogleCalendarEvents(token: string | null): Promise<GCalendarEvent[]> {
  const accessToken = requireToken(token);
  const params = new URLSearchParams({
    maxResults: '25',
    singleEvents: 'true',
    orderBy: 'startTime',
    timeMin: new Date(Date.now() - 1000 * 60 * 60 * 24 * 7).toISOString(),
  });
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Google Calendar API (${res.status}): ${err}`);
  }
  const data = (await res.json()) as { items?: GCalendarEvent[] };
  return data.items ?? [];
}

export async function createGoogleCalendarEvent(
  token: string | null,
  event: { title: string; date: string; time: string; location?: string; description?: string },
): Promise<GCalendarEvent> {
  const accessToken = requireToken(token);
  const [h, m] = (event.time || '08:00').split(':').map((n) => parseInt(n, 10));
  const start = new Date(`${event.date}T${String(h || 8).padStart(2, '0')}:${String(m || 0).padStart(2, '0')}:00`);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      summary: event.title,
      location: event.location || '',
      description: event.description || '',
      start: { dateTime: start.toISOString() },
      end: { dateTime: end.toISOString() },
    }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gagal membuat agenda Google Calendar (${res.status}): ${err}`);
  }
  return (await res.json()) as GCalendarEvent;
}

export async function deleteGoogleCalendarEvent(token: string | null, eventId: string): Promise<void> {
  const accessToken = requireToken(token);
  const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${eventId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gagal menghapus agenda Calendar (${res.status}): ${err}`);
  }
}

// ---------------- Google Chat v1 ----------------
export interface GChatSpace {
  name: string;
  displayName?: string;
  type?: string;
  spaceType?: string;
}

export interface GChatMessage {
  name: string;
  text?: string;
  createTime?: string;
  sender?: { displayName?: string; type?: string };
}

export async function listGoogleChatSpaces(token: string | null): Promise<GChatSpace[]> {
  const accessToken = requireToken(token);
  const res = await fetch('https://chat.googleapis.com/v1/spaces?pageSize=25', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const text = await res.text();
    if (res.status === 404) {
      throw new Error(
        'CHAT_APP_NOT_CONFIGURED: Aplikasi Google Chat belum dikonfigurasi pada Google Cloud Console.',
      );
    }
    throw new Error(`Google Chat API (${res.status}): ${text}`);
  }
  const data = (await res.json()) as { spaces?: GChatSpace[] };
  return data.spaces ?? [];
}

export async function listGoogleChatMessages(
  token: string | null,
  spaceName: string,
): Promise<GChatMessage[]> {
  const accessToken = requireToken(token);
  const res = await fetch(`https://chat.googleapis.com/v1/${spaceName}/messages?pageSize=30`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Gagal memuat pesan Google Chat (${res.status}): ${text}`);
  }
  const data = (await res.json()) as { messages?: GChatMessage[] };
  return data.messages ?? [];
}

export async function sendGoogleChatMessage(
  token: string | null,
  spaceName: string,
  text: string,
): Promise<GChatMessage> {
  const accessToken = requireToken(token);
  const res = await fetch(`https://chat.googleapis.com/v1/${spaceName}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gagal mengirim pesan Google Chat (${res.status}): ${err}`);
  }
  return (await res.json()) as GChatMessage;
}

// ---------------- Google People / Contacts v1 ----------------
export interface GContact {
  resourceName: string;
  names?: Array<{ displayName?: string }>;
  emailAddresses?: Array<{ value?: string }>;
  phoneNumbers?: Array<{ value?: string }>;
  organizations?: Array<{ name?: string; title?: string }>;
}

export async function listGoogleContacts(token: string | null): Promise<GContact[]> {
  const accessToken = requireToken(token);
  const res = await fetch(
    'https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers,organizations&pageSize=100',
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Google Contacts API (${res.status}): ${err}`);
  }
  const data = (await res.json()) as { connections?: GContact[] };
  return data.connections ?? [];
}

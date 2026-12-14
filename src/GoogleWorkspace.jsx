import React, { useEffect, useState } from 'react';
import { CalendarDays, Folder, FileText, Mail, Plus, ArrowLeft, RefreshCw, ExternalLink } from 'lucide-react';

const inputClass = "w-full min-w-0 px-3 py-2.5 rounded-xl bg-[#12110F] border border-[#332E26] text-sm focus:outline-none focus:border-[#F3B233]";
const buttonClass = "px-3 py-2 rounded-xl bg-[#F3B233] text-[#12110F] text-xs font-bold disabled:opacity-50";
const secondaryClass = "px-3 py-2 rounded-xl bg-[#12110F] border border-[#332E26] text-xs hover:border-[#F3B233] disabled:opacity-50";

export default function GoogleWorkspace({ api, connected }) {
  const [tab, setTab] = useState('drive');
  const [calendars, setCalendars] = useState([]);
  const [calendarId, setCalendarId] = useState('primary');
  const [events, setEvents] = useState([]);
  const [files, setFiles] = useState([]);
  const [folderId, setFolderId] = useState('root');
  const [folderStack, setFolderStack] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [email, setEmail] = useState({ to: '', subject: '', body: '' });
  const [event, setEvent] = useState({ summary: '', start: '', end: '', description: '' });
  const [newFile, setNewFile] = useState({ name: '', content: '' });
  const [newFolder, setNewFolder] = useState('');
  const [showEmail, setShowEmail] = useState(false);
  const [showEvent, setShowEvent] = useState(false);
  const [showFile, setShowFile] = useState(false);
  const [showFolder, setShowFolder] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function loadCalendars() {
    const data = await api('/google/calendars');
    setCalendars(data.calendars || []);
    if (data.calendars?.length && !data.calendars.some((c) => c.id === calendarId)) {
      setCalendarId(data.calendars.find((c) => c.primary)?.id || data.calendars[0].id);
    }
  }
  async function loadEvents(id = calendarId) {
    const data = await api('/google/calendars/' + encodeURIComponent(id) + '/events?max_results=50');
    setEvents(data.events || []);
  }
  async function loadFiles(id = folderId) {
    const data = await api('/google/drive/files?parent_id=' + encodeURIComponent(id));
    setFiles(data.files || []);
  }
  async function refresh() {
    setBusy(true); setError(''); setNotice('');
    try {
      if (tab === 'calendar') { await loadCalendars(); await loadEvents(); }
      else if (tab === 'drive') await loadFiles();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    if (!connected) return;
    Promise.all([loadCalendars(), loadFiles('root')]).catch((err) => setError(err.message));
  }, [connected]);

  async function run(action, success) {
    setBusy(true); setError(''); setNotice('');
    try { await action(); setNotice(success); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  async function openFolder(item) {
    setFolderStack((prev) => [...prev, { id: folderId, name: folderStack.length ? folderStack[folderStack.length - 1].childName : 'My Drive', childName: item.name }]);
    setFolderId(item.id);
    setSelectedFile(null);
    await run(() => loadFiles(item.id), 'Folder opened.');
  }
  async function goUp() {
    if (!folderStack.length) return;
    const next = folderStack.slice(0, -1);
    const parent = folderStack[folderStack.length - 1];
    setFolderStack(next);
    setFolderId(parent.id);
    await run(() => loadFiles(parent.id), 'Folder opened.');
  }
  async function inspectFile(item) {
    await run(async () => {
      const data = await api('/google/drive/files/' + encodeURIComponent(item.id));
      setSelectedFile(data);
    }, 'File details loaded.');
  }
  async function createDriveFile(e) {
    e.preventDefault();
    await run(async () => {
      await api('/google/drive/files', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...newFile, parent_id: folderId }) });
      setNewFile({ name: '', content: '' }); setShowFile(false); await loadFiles();
    }, 'File created in Google Drive.');
  }
  async function createDriveFolder(e) {
    e.preventDefault();
    await run(async () => {
      await api('/google/drive/folders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: newFolder, parent_id: folderId }) });
      setNewFolder(''); setShowFolder(false); await loadFiles();
    }, 'Folder created in Google Drive.');
  }
  async function sendEmail(e) {
    e.preventDefault();
    await run(async () => {
      await api('/google/gmail/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(email) });
      setEmail({ to: '', subject: '', body: '' }); setShowEmail(false);
    }, 'Email sent.');
  }
  async function createCalendarEvent(e) {
    e.preventDefault();
    await run(async () => {
      await api('/google/calendars/' + encodeURIComponent(calendarId) + '/events', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...event,
          start: new Date(event.start).toISOString(),
          end: new Date(event.end).toISOString(),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
        })
      });
      setEvent({ summary: '', start: '', end: '', description: '' }); setShowEvent(false); await loadEvents();
    }, 'Event created in the selected calendar.');
  }

  if (!connected) return <p className="text-xs text-[#F2ECE1]/50">Connect Google above to enable Gmail, Drive, and Calendar tools.</p>;

  return <section className="space-y-3 border-t border-[#332E26] pt-4">
    <div className="flex items-center justify-between gap-2">
      <div><h4 className="text-sm font-bold">Google Workspace</h4><p className="text-[11px] text-[#F2ECE1]/50">Gmail · Drive · Calendar</p></div>
      <button type="button" onClick={refresh} disabled={busy} className={secondaryClass}><RefreshCw className={'inline w-3.5 h-3.5 mr-1 ' + (busy ? 'animate-spin' : '')}/>Refresh</button>
    </div>
    <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#12110F] p-1 border border-[#332E26]">
      <button type="button" onClick={() => setTab('drive')} className={'rounded-lg py-2 text-xs ' + (tab === 'drive' ? 'bg-[#F3B233] text-[#12110F] font-bold' : 'text-[#F2ECE1]/65')}><Folder className="inline w-3.5 h-3.5 mr-1"/>Drive</button>
      <button type="button" onClick={() => { setTab('calendar'); run(async () => { await loadCalendars(); await loadEvents(); }, 'Calendar loaded.'); }} className={'rounded-lg py-2 text-xs ' + (tab === 'calendar' ? 'bg-[#F3B233] text-[#12110F] font-bold' : 'text-[#F2ECE1]/65')}><CalendarDays className="inline w-3.5 h-3.5 mr-1"/>Calendar</button>
      <button type="button" onClick={() => setTab('gmail')} className={'rounded-lg py-2 text-xs ' + (tab === 'gmail' ? 'bg-[#F3B233] text-[#12110F] font-bold' : 'text-[#F2ECE1]/65')}><Mail className="inline w-3.5 h-3.5 mr-1"/>Gmail</button>
    </div>
    {notice && <p className="text-xs text-[#F3B233]">{notice}</p>}
    {error && <p className="text-xs text-red-300">{error}</p>}

    {tab === 'drive' && <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={goUp} disabled={!folderStack.length || busy} className={secondaryClass}><ArrowLeft className="inline w-3.5 h-3.5 mr-1"/>Up</button>
        <span className="text-[11px] text-[#F2ECE1]/55 flex-1">{folderStack.length ? folderStack.map((x) => x.childName).join(' / ') : 'My Drive'}</span>
        <button type="button" onClick={() => setShowFolder((v) => !v)} className={secondaryClass}>New folder</button>
        <button type="button" onClick={() => setShowFile((v) => !v)} className={buttonClass}>New file</button>
      </div>
      {showFolder && <form onSubmit={createDriveFolder} className="flex gap-2"><input className={inputClass} placeholder="Folder name" value={newFolder} onChange={(e) => setNewFolder(e.target.value)} required/><button className={buttonClass} disabled={busy}>Create</button></form>}
      {showFile && <form onSubmit={createDriveFile} className="space-y-2 rounded-xl bg-[#12110F] border border-[#332E26] p-3"><input className={inputClass} placeholder="File name (e.g. notes.txt)" value={newFile.name} onChange={(e) => setNewFile((v) => ({...v, name:e.target.value}))} required/><textarea className={inputClass + ' min-h-24'} placeholder="File contents" value={newFile.content} onChange={(e) => setNewFile((v) => ({...v, content:e.target.value}))}/><div className="flex justify-end gap-2"><button type="button" className={secondaryClass} onClick={() => setShowFile(false)}>Cancel</button><button className={buttonClass} disabled={busy}>Create file</button></div></form>}
      <div className="space-y-1 max-h-64 overflow-y-auto">
        {files.length === 0 && <p className="text-xs text-[#F2ECE1]/45 py-3 text-center">This folder is empty.</p>}
        {files.map((item) => <div key={item.id} className="flex items-center gap-2 rounded-lg bg-[#12110F] border border-[#332E26] p-2">
          {item.mimeType === 'application/vnd.google-apps.folder' ? <Folder className="w-4 h-4 text-[#F3B233] shrink-0"/> : <FileText className="w-4 h-4 text-[#F2ECE1]/55 shrink-0"/>}
          <button type="button" onClick={() => item.mimeType === 'application/vnd.google-apps.folder' ? openFolder(item) : inspectFile(item)} className="text-left text-xs flex-1 min-w-0 truncate hover:text-[#F3B233]">{item.name}</button>
          {item.webViewLink && <a href={item.webViewLink} target="_blank" rel="noreferrer" title="Open in Google Drive" className="text-[#F2ECE1]/50"><ExternalLink className="w-3.5 h-3.5"/></a>}
        </div>)}
      </div>
      {selectedFile && <div className="rounded-xl border border-[#F3B233]/30 bg-[#12110F] p-3 space-y-2"><div className="flex justify-between gap-2"><strong className="text-xs break-all">{selectedFile.file?.name}</strong><button type="button" onClick={() => setSelectedFile(null)} className="text-xs text-[#F2ECE1]/50">Close</button></div><p className="text-[10px] text-[#F2ECE1]/50">{selectedFile.file?.mimeType}</p>{selectedFile.content !== null && selectedFile.content !== undefined ? <pre className="text-[11px] whitespace-pre-wrap break-words max-h-56 overflow-auto">{selectedFile.content}</pre> : <p className="text-xs text-[#F2ECE1]/60">{selectedFile.content_note}</p>}{selectedFile.file?.webViewLink && <a className="text-xs text-[#F3B233]" href={selectedFile.file.webViewLink} target="_blank" rel="noreferrer">Open file in Google Drive →</a>}</div>}
    </div>}

    {tab === 'calendar' && <div className="space-y-3">
      <label className="block text-[11px] text-[#F2ECE1]/60">Calendar to use</label>
      <select className={inputClass} value={calendarId} onChange={async (e) => { setCalendarId(e.target.value); await run(() => loadEvents(e.target.value), 'Calendar events loaded.'); }}>
        {calendars.map((c) => <option key={c.id} value={c.id}>{c.name}{c.primary ? ' (Primary)' : ''}</option>)}
      </select>
      <div className="flex justify-end"><button type="button" onClick={() => setShowEvent((v) => !v)} className={buttonClass}><Plus className="inline w-3.5 h-3.5 mr-1"/>Create event</button></div>
      {showEvent && <form onSubmit={createCalendarEvent} className="space-y-2 rounded-xl bg-[#12110F] border border-[#332E26] p-3"><input className={inputClass} placeholder="Event title" value={event.summary} onChange={(e) => setEvent((v) => ({...v,summary:e.target.value}))} required/><label className="block text-[10px] text-[#F2ECE1]/50">Starts</label><input type="datetime-local" className={inputClass} value={event.start} onChange={(e) => setEvent((v) => ({...v,start:e.target.value}))} required/><label className="block text-[10px] text-[#F2ECE1]/50">Ends</label><input type="datetime-local" className={inputClass} value={event.end} onChange={(e) => setEvent((v) => ({...v,end:e.target.value}))} required/><textarea className={inputClass} placeholder="Description (optional)" value={event.description} onChange={(e) => setEvent((v) => ({...v,description:e.target.value}))}/><button className={buttonClass} disabled={busy}>Save event</button></form>}
      <div className="space-y-2 max-h-64 overflow-y-auto">{events.length === 0 && <p className="text-xs text-[#F2ECE1]/45 text-center py-3">No upcoming events found.</p>}{events.map((item) => <div key={item.id} className="rounded-lg bg-[#12110F] border border-[#332E26] p-3"><p className="text-xs font-semibold">{item.summary}</p><p className="text-[10px] text-[#F2ECE1]/55 mt-1">{item.start?.dateTime ? new Date(item.start.dateTime).toLocaleString() : item.start?.date || ''}</p>{item.location && <p className="text-[10px] text-[#F2ECE1]/50">{item.location}</p>}</div>)}</div>
    </div>}

    {tab === 'gmail' && <form onSubmit={sendEmail} className="space-y-2">
      <p className="text-xs text-[#F2ECE1]/55">Send an email from your connected Gmail account.</p>
      <input type="email" className={inputClass} placeholder="Recipient email address" value={email.to} onChange={(e) => setEmail((v) => ({...v,to:e.target.value}))} required/>
      <input className={inputClass} placeholder="Subject" value={email.subject} onChange={(e) => setEmail((v) => ({...v,subject:e.target.value}))} required/>
      <textarea className={inputClass + ' min-h-32'} placeholder="Write your message..." value={email.body} onChange={(e) => setEmail((v) => ({...v,body:e.target.value}))} required/>
      <button className={buttonClass} disabled={busy}><Mail className="inline w-3.5 h-3.5 mr-1"/>Send email</button>
    </form>}
  </section>;
}

import React, { useState, useEffect, useRef } from 'react';
import GoogleWorkspace from './GoogleWorkspace.jsx';
import { createClient } from '@supabase/supabase-js';
import { Send, Settings, Brain, Trash2, Upload, Link2, LogOut, X, CheckCircle2, UserPlus, LogIn, Paperclip, Plus, MessageSquare } from 'lucide-react';

const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);
const BACKEND_URL = (import.meta.env.VITE_BACKEND_URL || '').replace(/\/$/, '');
const DEFAULT_AVATAR = './zippy-mascot.png';
const makeId = () => crypto.randomUUID();

export default function App() {
  const [session, setSession] = useState(null);
  const [authTab, setAuthTab] = useState('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [assistantNameDraft, setAssistantNameDraft] = useState('Zippy');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [profile, setProfile] = useState({ assistant_name: 'Zippy', avatar_url: DEFAULT_AVATAR });
  const [messages, setMessages] = useState([]);
  const [memories, setMemories] = useState([]);
  const [memoryCount, setMemoryCount] = useState(0);
  const [conversations, setConversations] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [googleConnected, setGoogleConnected] = useState(false);
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [sending, setSending] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState('Zippy');
  const [savingName, setSavingName] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const bottomRef = useRef(null);
  const textareaRef = useRef(null);
  const fileRef = useRef(null);

  async function api(path, options = {}) {
    const response = await fetch(BACKEND_URL + path, {
      ...options,
      headers: { Authorization: 'Bearer ' + session.access_token, ...(options.headers || {}) },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.detail || data.error || ('Request failed (' + response.status + ')'));
    return data;
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('google_connected') === 'true') {
      setGoogleConnected(true);
      setStatusMsg('Google account connected to Zippy!');
      window.history.replaceState({}, '', window.location.pathname);
    }
    supabase.auth.getSession().then(({ data: { session: s } }) => setSession(s));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) {
      setMessages([]);
      setMemories([]);
      setMemoryCount(0);
      setConversations([]);
      setConversationId(null);
      return;
    }
    loadWorkspace();
  }, [session]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  useEffect(() => {
    if (!textareaRef.current) return;
    textareaRef.current.style.height = 'auto';
    textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 176) + 'px';
  }, [input]);

  async function loadWorkspace() {
    try {
      const [workspace, chats] = await Promise.all([api('/workspace'), api('/conversations')]);
      const p = { assistant_name: workspace.profile?.assistant_name || 'Zippy', avatar_url: workspace.profile?.avatar_url || DEFAULT_AVATAR };
      setProfile(p);
      setNameDraft(p.assistant_name);
      setMemories(workspace.memories || []);
      setMemoryCount(workspace.memory_count ?? (workspace.memories || []).length);
      setGoogleConnected(Boolean(workspace.google_connected));
      setConversations(chats || []);
      if (chats?.length) await openConversation(chats[0].id, false);
      else {
        setConversationId(makeId());
        setMessages([]);
      }
    } catch (err) { setErrorMsg(err.message); }
  }

  async function refreshConversations() {
    try { setConversations(await api('/conversations')); } catch (err) { setErrorMsg(err.message); }
  }

  async function refreshWorkspace() {
    try {
      const data = await api('/workspace');
      setMemories(data.memories || []);
      setMemoryCount(data.memory_count ?? (data.memories || []).length);
      setProfile({
        assistant_name: data.profile?.assistant_name || 'Zippy',
        avatar_url: data.profile?.avatar_url || DEFAULT_AVATAR,
      });
    } catch (err) { setErrorMsg(err.message); }
  }

  async function openConversation(id, closeDrawer = true) {
    setLoadingConversation(true);
    try {
      const data = await api('/conversations/' + encodeURIComponent(id));
      setConversationId(id);
      setMessages(data.messages || []);
      if (closeDrawer) setHistoryOpen(false);
    } catch (err) { setErrorMsg(err.message); }
    finally { setLoadingConversation(false); }
  }

  function newConversation() {
    setConversationId(makeId());
    setMessages([]);
    setInput('');
    setAttachments([]);
    setHistoryOpen(false);
    setErrorMsg('');
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    setAuthBusy(true);
    try {
      if (authTab === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { assistant_name: assistantNameDraft.trim() } },
        });
        if (error) throw error;
        if (!data.session) setStatusMsg('Account created! Check your inbox to confirm your email, then sign in. Your assistant name will be saved when you first sign in.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err) { setErrorMsg(err.message || 'Authentication failed.'); }
    finally { setAuthBusy(false); }
  }

  function chooseFiles(e) {
    const chosen = Array.from(e.target.files || []);
    const good = chosen.filter((f) => f.size <= 15 * 1024 * 1024);
    if (good.length !== chosen.length) setErrorMsg('Each attachment must be smaller than 15 MB.');
    setAttachments((prev) => [...prev, ...good].slice(0, 5));
    e.target.value = '';
  }

  async function handleSend(e) {
    e.preventDefault();
    const text = input.trim();
    if ((!text && !attachments.length) || sending) return;
    const files = [...attachments];
    const chatId = conversationId || makeId();
    setConversationId(chatId);
    setInput('');
    setAttachments([]);
    setErrorMsg('');
    setMessages((prev) => [...prev, { id: 'local-' + Date.now(), role: 'user', content: text + (files.length ? '\n\n📎 ' + files.map((f) => f.name).join(', ') : '') }]);
    setSending(true);
    try {
      const form = new FormData();
      form.append('message', text);
      form.append('conversation_id', chatId);
      form.append('timezone', Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
      files.forEach((f) => form.append('files', f, f.name));
      const data = await api('/chat', { method: 'POST', body: form });
      setMessages((prev) => [...prev, { id: 'local-ai-' + Date.now(), role: 'assistant', content: data.reply }]);
      await refreshConversations();
      // Memory extraction runs in the backend after the chat response.
      window.setTimeout(refreshWorkspace, 1800);
    } catch (err) {
      setMessages((prev) => [...prev, { id: 'error-' + Date.now(), role: 'assistant', content: err.message || 'Request failed.' }]);
    } finally { setSending(false); }
  }

  async function saveName() {
    const name = nameDraft.trim();
    if (!name) return;
    setSavingName(true);
    try {
      const data = await api('/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ assistant_name: name }) });
      setProfile((p) => ({ ...p, assistant_name: data.profile?.assistant_name || name }));
      setStatusMsg('Assistant name saved.');
    } catch (err) { setErrorMsg(err.message); }
    finally { setSavingName(false); }
  }

  async function uploadAvatar(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { setErrorMsg('Avatar images must be smaller than 5 MB.'); e.target.value = ''; return; }
    setUploadingAvatar(true);
    try {
      const form = new FormData();
      form.append('file', file, file.name);
      const data = await api('/profile/avatar', { method: 'POST', body: form });
      setProfile((p) => ({ ...p, avatar_url: data.profile?.avatar_url || p.avatar_url }));
      setStatusMsg('Avatar saved.');
    } catch (err) { setErrorMsg(err.message); }
    finally { setUploadingAvatar(false); e.target.value = ''; }
  }

  async function deleteMemory(id) {
    try {
      await api('/memories/' + encodeURIComponent(id), { method: 'DELETE' });
      setMemories((prev) => prev.filter((m) => m.id !== id));
      setMemoryCount((count) => Math.max(0, count - 1));
    } catch (err) { setErrorMsg(err.message); }
  }

  function dateLabel(value) {
    if (!value) return '';
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  if (!session) {
    return <div className="min-h-screen bg-[#12110F] text-[#F2ECE1] flex flex-col justify-between px-4 py-8">
      <div className="max-w-5xl w-full mx-auto flex items-center justify-between"><div className="flex items-center gap-2.5"><span className="h-3 w-3 rounded-full bg-[#F3B233]" /><span className="text-xs font-bold tracking-[0.2em] uppercase">Afternoon AI</span></div><span className="text-xs text-[#F2ECE1]/70 bg-[#1C1915] border border-[#332E26] px-3 py-1 rounded-full">Zippy Personal AI</span></div>
      <div className="max-w-md w-full mx-auto my-8 bg-[#1C1915] border border-[#332E26] rounded-3xl p-7 sm:p-8 shadow-2xl">
        <div className="flex flex-col items-center text-center mb-6"><img src={DEFAULT_AVATAR} alt="Zippy Mascot" className="w-24 h-24 rounded-full object-cover bg-[#F2ECE1] border-2 border-[#F3B233] mb-4" /><h1 className="text-2xl sm:text-3xl font-bold">{authTab === 'signup' ? 'Create your Zippy account' : 'Welcome back to Zippy'}</h1><p className="text-sm text-[#F2ECE1]/70 mt-1.5">By <span className="text-[#F3B233] font-medium">Afternoon AI</span> · Renameable assistant, memory, and Google sync.</p></div>
        <div className="grid grid-cols-2 gap-1.5 bg-[#12110F] p-1.5 rounded-2xl border border-[#332E26] mb-6"><button type="button" onClick={() => { setAuthTab('signup'); setErrorMsg(''); setStatusMsg(''); }} className={'py-2.5 rounded-xl text-sm font-semibold ' + (authTab === 'signup' ? 'bg-[#F3B233] text-[#12110F]' : 'text-[#F2ECE1]/75')}><UserPlus className="inline w-4 h-4 mr-2" />Sign Up</button><button type="button" onClick={() => { setAuthTab('login'); setErrorMsg(''); setStatusMsg(''); }} className={'py-2.5 rounded-xl text-sm font-semibold ' + (authTab === 'login' ? 'bg-[#F3B233] text-[#12110F]' : 'text-[#F2ECE1]/75')}><LogIn className="inline w-4 h-4 mr-2" />Sign In</button></div>
        <form onSubmit={handleAuthSubmit} className="space-y-4">{authTab === 'signup' && <div><label className="block text-xs mb-1.5">What would you like to name your assistant?</label><input type="text" required maxLength={40} value={assistantNameDraft} onChange={(e) => setAssistantNameDraft(e.target.value)} placeholder="Zippy" className="w-full px-4 py-3 rounded-xl bg-[#12110F] border border-[#332E26] focus:outline-none focus:border-[#F3B233]" /><p className="text-[11px] text-[#F2ECE1]/45 mt-1">You can change this anytime in Customize.</p></div>}<div><label className="block text-xs mb-1.5">Email</label><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@afternoon.ai" className="w-full px-4 py-3 rounded-xl bg-[#12110F] border border-[#332E26] focus:outline-none focus:border-[#F3B233]" /></div><div><label className="block text-xs mb-1.5">Password</label><input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" className="w-full px-4 py-3 rounded-xl bg-[#12110F] border border-[#332E26] focus:outline-none focus:border-[#F3B233]" /></div>
          {errorMsg && <p className="text-xs text-red-400 bg-red-950/40 border border-red-900/60 rounded-xl px-3 py-2">{errorMsg}</p>}{statusMsg && <p className="text-xs text-[#F3B233] bg-[#F3B233]/10 border border-[#F3B233]/30 rounded-xl px-3 py-2">{statusMsg}</p>}
          <button type="submit" disabled={authBusy} className="w-full py-3 rounded-xl bg-[#F3B233] text-[#12110F] font-bold text-sm disabled:opacity-60">{authBusy ? 'Working...' : authTab === 'signup' ? 'Create Afternoon AI Account' : 'Sign In to Zippy'}</button></form>
      </div><footer className="text-center text-xs text-[#F2ECE1]/50">Afternoon AI · Built with Cream, Marigold &amp; Dark Mode</footer>
    </div>;
  }

  return <div className="min-h-screen bg-[#12110F] text-[#F2ECE1] flex flex-col">
    <header className="sticky top-0 z-20 bg-[#1C1915]/95 backdrop-blur border-b border-[#332E26] px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0"><button type="button" onClick={() => setHistoryOpen(true)} title="Past conversations" className="p-2 rounded-xl bg-[#12110F] border border-[#332E26] hover:border-[#F3B233]"><MessageSquare className="w-4 h-4 text-[#F3B233]" /></button><img src={profile.avatar_url || DEFAULT_AVATAR} alt={profile.assistant_name} className="w-10 h-10 rounded-full object-cover bg-[#F2ECE1] border border-[#F3B233] shrink-0" /><div className="min-w-0"><div className="font-bold truncate">{profile.assistant_name}</div><p className="text-xs text-[#F2ECE1]/65">{memoryCount} saved memories</p></div></div>
      <div className="flex items-center gap-2 shrink-0"><button type="button" onClick={newConversation} className="px-3 py-2 rounded-xl bg-[#12110F] border border-[#332E26] text-xs"><Plus className="inline w-4 h-4 mr-1 text-[#F3B233]" /><span className="hidden sm:inline">New chat</span></button><button type="button" onClick={() => setDrawerOpen(true)} className="px-3 py-2 rounded-xl bg-[#12110F] border border-[#332E26] text-xs"><Settings className="inline w-4 h-4 mr-1 text-[#F3B233]" /><span className="hidden sm:inline">Customize</span></button><button type="button" onClick={() => supabase.auth.signOut()} title="Sign out" className="p-2 rounded-xl bg-[#12110F] border border-[#332E26]"><LogOut className="w-4 h-4" /></button></div>
    </header>
    {statusMsg && <div className="bg-[#F3B233]/15 border-b border-[#F3B233]/30 px-4 py-2 text-center text-xs text-[#F3B233] flex items-center justify-center gap-2"><CheckCircle2 className="w-4 h-4" />{statusMsg}<button onClick={() => setStatusMsg('')}><X className="w-3 h-3" /></button></div>}
    {errorMsg && <div className="bg-red-950/40 border-b border-red-900/60 px-4 py-2 text-center text-xs text-red-300">{errorMsg}<button className="ml-3" onClick={() => setErrorMsg('')}>Dismiss</button></div>}
    <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-6 space-y-4 overflow-y-auto">
      {loadingConversation && <p className="text-center text-xs text-[#F2ECE1]/50">Loading conversation…</p>}
      {!loadingConversation && messages.length === 0 && <div className="text-center py-16 space-y-3"><img src={profile.avatar_url || DEFAULT_AVATAR} alt={profile.assistant_name} className="w-24 h-24 rounded-full mx-auto object-cover bg-[#F2ECE1] border-2 border-[#F3B233]" /><h2 className="text-xl font-bold">Hi, I'm {profile.assistant_name}!</h2><p className="text-sm text-[#F2ECE1]/70 max-w-md mx-auto">Tell me things you want me to remember, attach a file, or connect Google in settings to check your calendar and Gmail.</p></div>}
      {messages.map((m) => <div key={m.id} className={'flex items-end gap-2.5 min-w-0 ' + (m.role === 'user' ? 'justify-end' : 'justify-start')}>{m.role === 'assistant' && <img src={profile.avatar_url || DEFAULT_AVATAR} alt={profile.assistant_name} className="w-8 h-8 rounded-full object-cover border border-[#F3B233] shrink-0" />}<div className={'max-w-[88%] min-w-0 px-4 py-3 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] ' + (m.role === 'user' ? 'bg-[#F3B233] text-[#12110F] font-medium rounded-br-xs' : 'bg-[#1C1915] border border-[#332E26] text-[#F2ECE1] rounded-bl-xs')}>{m.content}</div></div>)}
      {sending && <div className="flex items-center gap-2.5 text-xs text-[#F2ECE1]/70"><img src={profile.avatar_url || DEFAULT_AVATAR} alt="" className="w-8 h-8 rounded-full border border-[#F3B233]" /><span className="animate-pulse">{profile.assistant_name} is thinking...</span></div>}
      <div ref={bottomRef} />
    </main>
    <form onSubmit={handleSend} className="bg-[#1C1915] border-t border-[#332E26] p-3 sm:p-4"><div className="max-w-3xl mx-auto">
      {attachments.length > 0 && <div className="flex flex-wrap gap-2 mb-2">{attachments.map((f, i) => <div key={f.name + i} className="flex items-center gap-2 max-w-full px-3 py-2 rounded-xl bg-[#12110F] border border-[#332E26] text-xs"><span className="truncate max-w-[190px]">{f.name}</span><button type="button" onClick={() => setAttachments((p) => p.filter((_, n) => n !== i))}><X className="w-3.5 h-3.5" /></button></div>)}</div>}
      <div className="flex items-end gap-2 rounded-2xl bg-[#12110F] border border-[#332E26] focus-within:border-[#F3B233] px-2.5 py-2"><input ref={fileRef} type="file" multiple accept=".pdf,.txt,.md,.csv,.json,image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif" onChange={chooseFiles} className="hidden" /><button type="button" onClick={() => fileRef.current?.click()} title="Attach files" className="p-2 text-[#F2ECE1]/65 hover:text-[#F3B233] shrink-0"><Paperclip className="w-5 h-5" /></button><textarea ref={textareaRef} rows={1} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} placeholder={'Chat with ' + profile.assistant_name + '...'} className="flex-1 min-w-0 max-h-44 resize-none overflow-y-auto overflow-x-hidden bg-transparent py-2 text-sm focus:outline-none whitespace-pre-wrap break-words [overflow-wrap:anywhere]" /><button type="submit" disabled={sending || (!input.trim() && !attachments.length)} className="p-3 rounded-xl bg-[#F3B233] text-[#12110F] disabled:opacity-40 shrink-0"><Send className="w-4 h-4" /></button></div><p className="text-[10px] text-[#F2ECE1]/35 mt-2 text-center">Attach documents or images · Enter to send · Shift + Enter for a new line</p>
    </div></form>

    {historyOpen && <div className="fixed inset-0 z-50 bg-black/70 flex justify-start"><div className="w-full max-w-sm bg-[#1C1915] border-r border-[#332E26] h-full p-5 overflow-y-auto space-y-4"><div className="flex items-center justify-between border-b border-[#332E26] pb-4"><div><h3 className="font-bold text-lg">Past conversations</h3><p className="text-xs text-[#F2ECE1]/55">{conversations.length} conversations</p></div><button onClick={() => setHistoryOpen(false)}><X className="w-5 h-5" /></button></div><button onClick={newConversation} className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#F3B233] text-[#12110F] font-bold text-sm"><Plus className="w-4 h-4" />New conversation</button>{conversations.length === 0 ? <p className="text-sm text-[#F2ECE1]/55 text-center py-8">Your conversations will appear here.</p> : conversations.map((c) => <button key={c.id} onClick={() => openConversation(c.id)} className={'w-full text-left p-3 rounded-xl border ' + (conversationId === c.id ? 'bg-[#F3B233]/10 border-[#F3B233]/50' : 'bg-[#12110F] border-[#332E26] hover:border-[#F3B233]/50')}><div className="flex gap-2"><MessageSquare className="w-4 h-4 text-[#F3B233] mt-0.5 shrink-0" /><div className="min-w-0"><p className="text-sm font-medium truncate">{c.title || 'New conversation'}</p><p className="text-[11px] text-[#F2ECE1]/45 mt-1">{dateLabel(c.updated_at)} · {c.message_count} messages</p></div></div></button>)}</div></div>}

    {drawerOpen && <div className="fixed inset-0 z-50 bg-black/70 flex justify-end"><div className="w-full max-w-md bg-[#1C1915] border-l border-[#332E26] h-full p-6 overflow-y-auto space-y-6">
      <div className="flex items-center justify-between border-b border-[#332E26] pb-4"><h3 className="font-bold text-lg">Customize {profile.assistant_name}</h3><button onClick={() => setDrawerOpen(false)}><X className="w-5 h-5" /></button></div>
      <div className="space-y-2"><label className="block text-xs uppercase tracking-wider text-[#F2ECE1]/70">Avatar</label><div className="flex items-center gap-4"><img src={profile.avatar_url || DEFAULT_AVATAR} alt="Avatar preview" className="w-16 h-16 rounded-full object-cover border-2 border-[#F3B233]" /><label className="cursor-pointer px-4 py-2.5 rounded-xl bg-[#12110F] border border-[#332E26] hover:border-[#F3B233] text-xs font-semibold flex items-center gap-2"><Upload className="w-4 h-4 text-[#F3B233]" />{uploadingAvatar ? 'Uploading...' : 'Upload Avatar'}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={uploadAvatar} className="hidden" disabled={uploadingAvatar} /></label></div><p className="text-[11px] text-[#F2ECE1]/40">PNG, JPEG, WebP, or GIF · Up to 5 MB</p></div>
      <div className="space-y-2"><label className="block text-xs uppercase tracking-wider text-[#F2ECE1]/70">Assistant Name</label><div className="flex gap-2"><input type="text" maxLength={40} value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-[#12110F] border border-[#332E26] text-sm focus:outline-none focus:border-[#F3B233]" /><button onClick={saveName} disabled={savingName || !nameDraft.trim()} className="px-4 py-2.5 rounded-xl bg-[#F3B233] text-[#12110F] font-bold text-xs disabled:opacity-50">{savingName ? 'Saving' : 'Save'}</button></div></div>
      <div className="space-y-2"><label className="block text-xs uppercase tracking-wider text-[#F2ECE1]/70">Google Workspace OAuth</label><a href={BACKEND_URL + '/auth/google/start?token=' + encodeURIComponent(session.access_token)} className="w-full px-4 py-3 rounded-xl bg-[#12110F] border border-[#332E26] hover:border-[#F3B233] flex items-center justify-between text-sm"><span><Link2 className="inline w-4 h-4 mr-2 text-[#F3B233]" />{googleConnected ? 'Reconnect Google' : 'Connect Google Account'}</span><span className="text-xs font-semibold text-[#F3B233]">Authorize →</span></a></div>
      <GoogleWorkspace api={api} connected={googleConnected} />
      <div className="space-y-3"><div className="flex items-center gap-2"><Brain className="w-4 h-4 text-[#F3B233]" /><span className="text-xs uppercase tracking-wider text-[#F2ECE1]/70">Memory Bank ({memoryCount})</span></div>{memories.length === 0 ? <p className="text-xs text-[#F2ECE1]/55 bg-[#12110F] border border-[#332E26] rounded-xl p-3">No memories saved yet. Share preferences or details in chat and {profile.assistant_name} will store them here.</p> : <div className="space-y-2">{memories.map((mem) => <div key={mem.id} className="p-3 rounded-xl bg-[#12110F] border border-[#332E26] flex items-start justify-between gap-2 text-xs"><span className="break-words">{mem.fact}</span><button onClick={() => deleteMemory(mem.id)} className="text-[#F2ECE1]/50 hover:text-red-400 shrink-0" title="Delete memory"><Trash2 className="w-3.5 h-3.5" /></button></div>)}</div>}</div>
    </div></div>}
  </div>;
}

import React, { useState, useEffect, useRef } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  Send,
  Settings,
  Brain,
  Trash2,
  Upload,
  Link2,
  LogOut,
  X,
  CheckCircle2,
  UserPlus,
  LogIn,
} from 'lucide-react';

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

const BACKEND_URL = (import.meta.env.VITE_BACKEND_URL || '').replace(/\/$/, '');
const DEFAULT_AVATAR = './zippy-mascot.png';

export default function App() {
  const [session, setSession] = useState(null);
  const [authTab, setAuthTab] = useState('signup'); // 'signup' | 'login'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [profile, setProfile] = useState({
    assistant_name: 'Zippy',
    avatar_url: DEFAULT_AVATAR,
  });
  const [messages, setMessages] = useState([]);
  const [memories, setMemories] = useState([]);
  const [googleConnected, setGoogleConnected] = useState(false);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState('Zippy');
  const [savingName, setSavingName] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const bottomRef = useRef(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('google_connected') === 'true') {
      setGoogleConnected(true);
      setStatusMsg('Google account connected to Zippy!');
      window.history.replaceState({}, '', window.location.pathname);
    }

    supabase.auth.getSession().then(({ data: { session: s } }) => setSession(s));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session) {
      loadWorkspace(session.user.id);
    } else {
      setMessages([]);
      setMemories([]);
    }
  }, [session]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  async function loadWorkspace(userId) {
    const [{ data: prof }, { data: msgs }, { data: mems }] = await Promise.all([
      supabase.from('profiles').select('*').eq('user_id', userId).maybe_single(),
      supabase.from('messages').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
      supabase.from('memories').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    ]);

    if (prof) {
      const avatar = prof.avatar_url || DEFAULT_AVATAR;
      setProfile({ assistant_name: prof.assistant_name || 'Zippy', avatar_url: avatar });
      setNameDraft(prof.assistant_name || 'Zippy');
    } else {
      setProfile({ assistant_name: 'Zippy', avatar_url: DEFAULT_AVATAR });
      setNameDraft('Zippy');
    }

    if (msgs) setMessages(msgs);
    if (mems) setMemories(mems);
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    setAuthBusy(true);

    try {
      if (authTab === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        if (!data.session) {
          setStatusMsg('Account created! Check your inbox to confirm your email, then sign in.');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err) {
      setErrorMsg(err.message || 'Authentication failed.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSend(e) {
    e.preventDefault();
    if (!input.trim() || sending || !session) return;

    const text = input.trim();
    setInput('');
    setErrorMsg('');
    setMessages((prev) => [...prev, { id: `temp-${Date.now()}`, role: 'user', content: text }]);
    setSending(true);

    try {
      const res = await fetch(`${BACKEND_URL}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ message: text }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Zippy had trouble replying.');
      }

      setMessages((prev) => [
        ...prev,
        { id: `temp-ai-${Date.now()}`, role: 'assistant', content: data.reply },
      ]);

      setTimeout(() => loadWorkspace(session.user.id), 1800);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { id: `err-${Date.now()}`, role: 'assistant', content: err.message || 'Request failed.' },
      ]);
    } finally {
      setSending(false);
    }
  }

  async function handleRename() {
    const trimmed = nameDraft.trim();
    if (!trimmed || !session) return;
    setSavingName(true);
    await supabase.from('profiles').update({ assistant_name: trimmed }).eq('user_id', session.user.id);
    setProfile((prev) => ({ ...prev, assistant_name: trimmed }));
    setSavingName(false);
  }

  async function handleAvatarChange(e) {
    const file = e.target.files?.[0];
    if (!file || !session) return;
    setUploadingAvatar(true);

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = `${session.user.id}/${Date.now()}-${safeName}`;

    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(filePath, file, { upsert: true });

    if (!uploadError) {
      const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(filePath);
      await supabase
        .from('profiles')
        .update({ avatar_url: urlData.publicUrl })
        .eq('user_id', session.user.id);
      setProfile((prev) => ({ ...prev, avatar_url: urlData.publicUrl }));
    }
    setUploadingAvatar(false);
  }

  async function handleDeleteMemory(memoryId) {
    await supabase.from('memories').delete().eq('id', memoryId);
    setMemories((prev) => prev.filter((m) => m.id !== memoryId));
  }

  // SIGNUP & LOGIN PAGE (Cream #F2ECE1, Marigold Yellow #F3B233, Obsidian Dark #12110F)
  if (!session) {
    return (
      <div className="min-h-screen bg-[#12110F] text-[#F2ECE1] flex flex-col justify-between px-4 py-8">
        <div className="max-w-5xl w-full mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="h-3 w-3 rounded-full bg-[#F3B233]" />
            <span className="text-xs font-bold tracking-[0.2em] uppercase text-[#F2ECE1]">
              Afternoon AI
            </span>
          </div>
          <span className="text-xs text-[#F2ECE1]/70 bg-[#1C1915] border border-[#332E26] px-3 py-1 rounded-full">
            Zippy Personal AI
          </span>
        </div>

        <div className="max-w-md w-full mx-auto my-8 bg-[#1C1915] border border-[#332E26] rounded-3xl p-7 sm:p-8 shadow-2xl">
          <div className="flex flex-col items-center text-center mb-6">
            <img
              src={DEFAULT_AVATAR}
              onError={(e) => {
                e.currentTarget.src = DEFAULT_AVATAR;
              }}
              alt="Zippy Mascot"
              className="w-24 h-24 rounded-full object-cover bg-[#F2ECE1] border-2 border-[#F3B233] shadow-lg mb-4"
            />
            <h1 className="text-2xl sm:text-3xl font-bold text-[#F2ECE1]">
              {authTab === 'signup' ? 'Create your Zippy account' : 'Welcome back to Zippy'}
            </h1>
            <p className="text-sm text-[#F2ECE1]/70 mt-1.5">
              By <span className="text-[#F3B233] font-medium">Afternoon AI</span> · Renameable assistant, memory, and Google sync.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1.5 bg-[#12110F] p-1.5 rounded-2xl border border-[#332E26] mb-6">
            <button
              type="button"
              onClick={() => {
                setAuthTab('signup');
                setErrorMsg('');
                setStatusMsg('');
              }}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition ${
                authTab === 'signup'
                  ? 'bg-[#F3B233] text-[#12110F]'
                  : 'text-[#F2ECE1]/75 hover:text-[#F2ECE1]'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              Sign Up
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthTab('login');
                setErrorMsg('');
                setStatusMsg('');
              }}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition ${
                authTab === 'login'
                  ? 'bg-[#F3B233] text-[#12110F]'
                  : 'text-[#F2ECE1]/75 hover:text-[#F2ECE1]'
              }`}
            >
              <LogIn className="w-4 h-4" />
              Sign In
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#F2ECE1]/80 mb-1.5">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@afternoon.ai"
                className="w-full px-4 py-3 rounded-xl bg-[#12110F] border border-[#332E26] text-[#F2ECE1] placeholder-[#F2ECE1]/35 focus:outline-none focus:border-[#F3B233]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#F2ECE1]/80 mb-1.5">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full px-4 py-3 rounded-xl bg-[#12110F] border border-[#332E26] text-[#F2ECE1] placeholder-[#F2ECE1]/35 focus:outline-none focus:border-[#F3B233]"
              />
            </div>

            {errorMsg && (
              <p className="text-xs text-red-400 bg-red-950/40 border border-red-900/60 rounded-xl px-3 py-2">
                {errorMsg}
              </p>
            )}

            {statusMsg && (
              <p className="text-xs text-[#F3B233] bg-[#F3B233]/10 border border-[#F3B233]/30 rounded-xl px-3 py-2">
                {statusMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="w-full py-3 rounded-xl bg-[#F3B233] hover:bg-[#e1a224] text-[#12110F] font-bold text-sm transition disabled:opacity-60"
            >
              {authBusy
                ? 'Working...'
                : authTab === 'signup'
                ? 'Create Afternoon AI Account'
                : 'Sign In to Zippy'}
            </button>
          </form>
        </div>

        <footer className="text-center text-xs text-[#F2ECE1]/50">
          Afternoon AI · Built with Cream, Marigold &amp; Dark Mode
        </footer>
      </div>
    );
  }

  // MAIN CHAT WORKSPACE
  return (
    <div className="min-h-screen bg-[#12110F] text-[#F2ECE1] flex flex-col">
      <header className="sticky top-0 z-20 bg-[#1C1915]/95 backdrop-blur border-b border-[#332E26] px-4 sm:px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img
            src={profile.avatar_url || DEFAULT_AVATAR}
            onError={(e) => {
              e.currentTarget.src = DEFAULT_AVATAR;
            }}
            alt={profile.assistant_name}
            className="w-10 h-10 rounded-full object-cover bg-[#F2ECE1] border border-[#F3B233]"
          />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-base text-[#F2ECE1]">{profile.assistant_name}</span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#F3B233]/15 text-[#F3B233] border border-[#F3B233]/30">
                Afternoon AI
              </span>
            </div>
            <p className="text-xs text-[#F2ECE1]/65">{memories.length} saved memories</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#12110F] hover:bg-[#26221C] border border-[#332E26] hover:border-[#F3B233] text-xs sm:text-sm font-medium text-[#F2ECE1] transition"
          >
            <Settings className="w-4 h-4 text-[#F3B233]" />
            <span>Customize &amp; Memory</span>
          </button>

          <button
            type="button"
            onClick={() => supabase.auth.signOut()}
            title="Sign out"
            className="p-2 rounded-xl bg-[#12110F] hover:bg-[#26221C] border border-[#332E26] text-[#F2ECE1]/75 hover:text-[#F3B233] transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {statusMsg && (
        <div className="bg-[#F3B233]/15 border-b border-[#F3B233]/30 px-4 py-2 text-center text-xs text-[#F3B233] flex items-center justify-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{statusMsg}</span>
        </div>
      )}

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-6 space-y-4 overflow-y-auto">
        {messages.length === 0 && (
          <div className="text-center py-16 space-y-3">
            <img
              src={profile.avatar_url || DEFAULT_AVATAR}
              onError={(e) => {
                e.currentTarget.src = DEFAULT_AVATAR;
              }}
              alt={profile.assistant_name}
              className="w-24 h-24 rounded-full mx-auto object-cover bg-[#F2ECE1] border-2 border-[#F3B233]"
            />
            <h2 className="text-xl font-bold text-[#F2ECE1]">
              Hi, I&apos;m {profile.assistant_name}!
            </h2>
            <p className="text-sm text-[#F2ECE1]/70 max-w-md mx-auto">
              Tell me things you want me to remember, rename me anytime, or connect Google in settings to check your calendar and Gmail.
            </p>
          </div>
        )}

        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex items-end gap-2.5 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {m.role === 'assistant' && (
              <img
                src={profile.avatar_url || DEFAULT_AVATAR}
                onError={(e) => {
                  e.currentTarget.src = DEFAULT_AVATAR;
                }}
                alt={profile.assistant_name}
                className="w-8 h-8 rounded-full object-cover bg-[#F2ECE1] border border-[#F3B233] shrink-0"
              />
            )}
            <div
              className={`max-w-[82%] px-4 py-3 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-[#F3B233] text-[#12110F] font-medium rounded-br-xs'
                  : 'bg-[#1C1915] border border-[#332E26] text-[#F2ECE1] rounded-bl-xs'
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}

        {sending && (
          <div className="flex items-center gap-2.5 text-xs text-[#F2ECE1]/70">
            <img
              src={profile.avatar_url || DEFAULT_AVATAR}
              onError={(e) => {
                e.currentTarget.src = DEFAULT_AVATAR;
              }}
              alt={profile.assistant_name}
              className="w-8 h-8 rounded-full object-cover bg-[#F2ECE1] border border-[#F3B233]"
            />
            <span className="animate-pulse">{profile.assistant_name} is thinking...</span>
          </div>
        )}

        <div ref={bottomRef} />
      </main>

      <form onSubmit={handleSend} className="bg-[#1C1915] border-t border-[#332E26] p-4">
        <div className="max-w-3xl mx-auto flex gap-2.5">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Chat with ${profile.assistant_name}...`}
            className="flex-1 px-4 py-3 rounded-xl bg-[#12110F] border border-[#332E26] text-[#F2ECE1] placeholder-[#F2ECE1]/40 focus:outline-none focus:border-[#F3B233]"
          />
          <button
            type="submit"
            disabled={sending}
            className="px-5 py-3 rounded-xl bg-[#F3B233] hover:bg-[#e1a224] text-[#12110F] font-bold flex items-center justify-center transition disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>

      {/* SETTINGS DRAWER: RENAME, AVATAR, GOOGLE OAUTH & MEMORIES */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-md bg-[#1C1915] border-l border-[#332E26] h-full p-6 overflow-y-auto space-y-6">
            <div className="flex items-center justify-between border-b border-[#332E26] pb-4">
              <h3 className="font-bold text-lg text-[#F2ECE1]">Customize {profile.assistant_name}</h3>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="text-[#F2ECE1]/70 hover:text-[#F3B233]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Avatar */}
            <div className="space-y-2">
              <label className="block text-xs uppercase tracking-wider text-[#F2ECE1]/70">Avatar</label>
              <div className="flex items-center gap-4">
                <img
                  src={profile.avatar_url || DEFAULT_AVATAR}
                  onError={(e) => {
                    e.currentTarget.src = DEFAULT_AVATAR;
                  }}
                  alt="Avatar preview"
                  className="w-16 h-16 rounded-full object-cover bg-[#F2ECE1] border-2 border-[#F3B233]"
                />
                <label className="cursor-pointer px-4 py-2.5 rounded-xl bg-[#12110F] border border-[#332E26] hover:border-[#F3B233] text-xs font-semibold flex items-center gap-2 transition">
                  <Upload className="w-4 h-4 text-[#F3B233]" />
                  <span>{uploadingAvatar ? 'Uploading...' : 'Upload Avatar'}</span>
                  <input type="file" accept="image/*" onChange={handleAvatarChange} className="hidden" />
                </label>
              </div>
            </div>

            {/* Rename */}
            <div className="space-y-2">
              <label className="block text-xs uppercase tracking-wider text-[#F2ECE1]/70">
                Assistant Name
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#12110F] border border-[#332E26] text-sm text-[#F2ECE1] focus:outline-none focus:border-[#F3B233]"
                />
                <button
                  type="button"
                  onClick={handleRename}
                  disabled={savingName}
                  className="px-4 py-2.5 rounded-xl bg-[#F3B233] hover:bg-[#e1a224] text-[#12110F] font-bold text-xs transition"
                >
                  {savingName ? 'Saving' : 'Save'}
                </button>
              </div>
            </div>

            {/* Google OAuth */}
            <div className="space-y-2">
              <label className="block text-xs uppercase tracking-wider text-[#F2ECE1]/70">
                Google Workspace OAuth
              </label>
              <a
                href={`${BACKEND_URL}/auth/google/start?token=${encodeURIComponent(session.access_token)}`}
                className="w-full px-4 py-3 rounded-xl bg-[#12110F] border border-[#332E26] hover:border-[#F3B233] flex items-center justify-between text-sm transition"
              >
                <span className="flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-[#F3B233]" />
                  <span>{googleConnected ? 'Reconnect Google' : 'Connect Google Account'}</span>
                </span>
                <span className="text-xs font-semibold text-[#F3B233]">Authorize →</span>
              </a>
            </div>

            {/* Saved Memories */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Brain className="w-4 h-4 text-[#F3B233]" />
                <span className="text-xs uppercase tracking-wider text-[#F2ECE1]/70">
                  Memory Bank ({memories.length})
                </span>
              </div>

              {memories.length === 0 ? (
                <p className="text-xs text-[#F2ECE1]/55 bg-[#12110F] border border-[#332E26] rounded-xl p-3">
                  No memories saved yet. Share preferences or details in chat and {profile.assistant_name} will store them here.
                </p>
              ) : (
                <div className="space-y-2">
                  {memories.map((mem) => (
                    <div
                      key={mem.id}
                      className="p-3 rounded-xl bg-[#12110F] border border-[#332E26] flex items-start justify-between gap-2 text-xs text-[#F2ECE1]"
                    >
                      <span>{mem.fact}</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteMemory(mem.id)}
                        className="text-[#F2ECE1]/50 hover:text-red-400 shrink-0"
                        title="Delete memory"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

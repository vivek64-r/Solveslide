import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Edit3,
  FileQuestion,
  Plus,
  Presentation,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import {
  createNotification,
  createPresentation,
  createQuestionSet,
  deleteConversation,
  listConversations,
  makeDocId,
  upsertConversation,
} from '../lib/firestoreService.ts';
import { BUILTIN_TEMPLATES } from '../data/templates.ts';
import { buildSlidesFromSpecs, type StructuredSlideSpec } from '../lib/layoutEngine.ts';
import type { ChatMessage, ConversationDoc, GeneratedQuestion } from '../types/canonical.ts';

const STARTER_PROMPTS = [
  'Class 10 Science ke Light chapter se 10 objective questions banao',
  'Class 12 Physics Electrostatics par 10 slides ki Hindi presentation banao',
  'Create 8 CBSE Class 9 Maths short answer questions with marking scheme',
  'Build an 8-slide startup pitch deck for an EdTech institute platform',
];

export function AiChatPage() {
  const { user, profile, spendCredits } = useAuth();
  const navigate = useNavigate();

  const [conversations, setConversations] = useState<ConversationDoc[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [detectedIntent, setDetectedIntent] = useState<Record<string, unknown>>({});
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [generatingOutput, setGeneratingOutput] = useState(false);
  const [error, setError] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  useEffect(() => {
    if (!user) return;
    void listConversations(user.uid)
      .then((list) => {
        setConversations(list);
        if (list.length > 0 && !activeId) {
          setActiveId(list[0].id);
          setMessages(list[0].messages || []);
          setDetectedIntent(list[0].detectedIntent || {});
        }
      })
      .catch((err) => console.error(err));
  }, [user]);

  const startNewConversation = () => {
    setActiveId('');
    setMessages([]);
    setDetectedIntent({});
    setError('');
  };

  const selectConversation = (c: ConversationDoc) => {
    setActiveId(c.id);
    setMessages(c.messages || []);
    setDetectedIntent(c.detectedIntent || {});
    setError('');
  };

  const handleDeleteConversation = async (id: string) => {
    await deleteConversation(id);
    const remaining = conversations.filter((c) => c.id !== id);
    setConversations(remaining);
    if (activeId === id) {
      if (remaining[0]) {
        selectConversation(remaining[0]);
      } else {
        startNewConversation();
      }
    }
  };

  const handleRenameSubmit = async (id: string) => {
    if (!user || !renameText.trim()) {
      setRenamingId(null);
      return;
    }
    const target = conversations.find((c) => c.id === id);
    if (!target) return;
    await upsertConversation(
      user.uid,
      { id, title: renameText.trim(), messages: target.messages, detectedIntent: target.detectedIntent },
      false,
    );
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title: renameText.trim() } : c)),
    );
    setRenamingId(null);
  };

  const sendMessage = async (textToSend?: string) => {
    if (!user) return;
    const content = (textToSend ?? input).trim();
    if (!content || sending) return;
    if ((profile?.credits ?? 0) < 1) {
      setError('Insufficient credits. Please check your Credits page.');
      return;
    }

    setError('');
    setInput('');
    setSending(true);

    const userMsg: ChatMessage = {
      id: `m-${Date.now()}`,
      role: 'user',
      content,
      timestamp: new Date().toISOString(),
    };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);

    try {
      const res = await authFetch('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({ role: m.role, content: m.content })),
          previousIntent: detectedIntent,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI Assistant failed');

      await spendCredits(data.creditCost || 1, 'ai_chat', content.slice(0, 120));

      const assistantMsg: ChatMessage = {
        id: `m-${Date.now() + 1}`,
        role: 'assistant',
        content: data.reply || 'Please provide a few more details.',
        timestamp: new Date().toISOString(),
        detectedIntent: data.detectedIntent,
        followUpSuggestions: data.followUpSuggestions || [],
        readyToGenerate: Boolean(data.readyToGenerate),
        actionType: data.actionType || 'clarification',
      };

      const finalMessages = [...nextMessages, assistantMsg];
      const mergedIntent = { ...detectedIntent, ...(data.detectedIntent || {}) };
      setMessages(finalMessages);
      setDetectedIntent(mergedIntent);

      const isNew = !activeId;
      const convId = activeId || makeDocId('conv');
      const title = isNew
        ? content.slice(0, 60)
        : conversations.find((c) => c.id === convId)?.title || content.slice(0, 60);

      await upsertConversation(
        user.uid,
        { id: convId, title, messages: finalMessages, detectedIntent: mergedIntent },
        isNew,
      );

      if (isNew) {
        setActiveId(convId);
        setConversations((prev) => [
          { id: convId, ownerId: user.uid, title, messages: finalMessages, detectedIntent: mergedIntent },
          ...prev,
        ]);
      } else {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId ? { ...c, messages: finalMessages, detectedIntent: mergedIntent } : c,
          ),
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI assistant.');
    } finally {
      setSending(false);
    }
  };

  const handleRegenerateLast = async () => {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;
    const trimmed = messages.slice(0, messages.lastIndexOf(lastUser));
    setMessages(trimmed);
    await sendMessage(lastUser.content);
  };

  const executeIntentGeneration = async (targetType: 'questions' | 'presentation') => {
    if (!user || generatingOutput) return;
    setError('');
    setGeneratingOutput(true);
    try {
      const subject = String(detectedIntent.subject || 'Science');
      const chapter = String(detectedIntent.chapter || detectedIntent.topic || 'Core Concepts');
      const className = String(detectedIntent.className || 'Class 10');
      const language = String(detectedIntent.language || 'English');
      const quantity = Number(detectedIntent.quantity || 10);

      if (targetType === 'questions') {
        const res = await authFetch('/api/ai/generate-questions', {
          method: 'POST',
          body: JSON.stringify({
            idempotencyKey: `chat-q-${Date.now()}`,
            mode: 'ai',
            className,
            board: String(detectedIntent.examPattern || 'CBSE'),
            subject,
            chapter,
            count: Math.min(25, Math.max(5, quantity)),
            category:
              detectedIntent.questionCategory === 'subjective'
                ? 'subjective'
                : detectedIntent.questionCategory === 'mixed'
                  ? 'mixed'
                  : 'objective',
            questionTypes: ['MCQ'],
            difficulty: ['Easy', 'Medium', 'Hard', 'Mixed'].includes(String(detectedIntent.difficulty))
              ? String(detectedIntent.difficulty)
              : 'Mixed',
            language,
            marksPerQuestion: 1,
            includeAnswers: true,
            includeExplanations: true,
            includeMarkingScheme: true,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Generation failed');

        await spendCredits(data.creditCost || 2, 'generate_questions', `${subject} - ${chapter}`);
        const questions: GeneratedQuestion[] = data.questions || [];
        await createQuestionSet(user.uid, {
          title: `${className} ${subject} — ${chapter}`,
          mode: 'ai',
          className,
          board: String(detectedIntent.examPattern || 'CBSE'),
          subject,
          chapter,
          language,
          difficulty: String(detectedIntent.difficulty || 'Mixed'),
          totalMarks: questions.reduce((s, q) => s + q.marks, 0),
          durationMinutes: 45,
          questions,
        });
        await createNotification(
          user.uid,
          'Question set generated from AI Chat',
          `${questions.length} questions created for ${chapter}.`,
          'generation',
        );
        navigate('/my-questions');
      } else {
        const res = await authFetch('/api/ai/generate-presentation', {
          method: 'POST',
          body: JSON.stringify({
            idempotencyKey: `chat-p-${Date.now()}`,
            topic: `${subject}: ${chapter}`,
            className,
            subject,
            language,
            slideCount: Math.min(20, Math.max(6, quantity)),
            audience: 'Students',
            depth: 'Standard',
            includeQuizSlides: true,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Presentation generation failed');

        await spendCredits(data.creditCost || 5, 'generate_presentation', `${subject} - ${chapter}`);
        const tpl = BUILTIN_TEMPLATES[0];
        const canonicalSlides = buildSlidesFromSpecs(
          (data.slides || []) as StructuredSlideSpec[],
          tpl,
          { subject, className, chapter },
        );
        const presId = await createPresentation(user.uid, {
          title: data.title || `${className} ${subject}: ${chapter}`,
          subject,
          className,
          language,
          templateId: tpl.id,
          aspectRatio: '16:9',
          slideCount: canonicalSlides.length,
          slides: canonicalSlides,
          status: 'draft',
        });
        await createNotification(
          user.uid,
          'Presentation created from AI Chat',
          `${canonicalSlides.length} editable slides are ready in the editor.`,
          'generation',
        );
        navigate(`/editor/${presId}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setGeneratingOutput(false);
    }
  };

  return (
    <AppShell
      title="AI Chat"
      fullBleed
      actions={
        <button
          type="button"
          onClick={startNewConversation}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:opacity-95 rounded-xl"
        >
          <Plus className="w-3.5 h-3.5" />
          New Chat
        </button>
      }
    >
      <div className="h-[calc(100vh-4rem)] flex overflow-hidden">
        {/* Conversation History Sidebar */}
        <aside className="hidden md:flex w-64 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex-col">
          <div className="p-3 border-b border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={startNewConversation}
              className="w-full py-2 px-3 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-2"
            >
              <Plus className="w-3.5 h-3.5" />
              New Conversation
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {conversations.length === 0 ? (
              <p className="p-3 text-xs text-slate-500">No saved conversations yet.</p>
            ) : (
              conversations.map((c) => (
                <div
                  key={c.id}
                  className={`group flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs cursor-pointer ${
                    activeId === c.id
                      ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-medium'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                  onClick={() => selectConversation(c)}
                >
                  {renamingId === c.id ? (
                    <input
                      autoFocus
                      value={renameText}
                      onChange={(e) => setRenameText(e.target.value)}
                      onBlur={() => void handleRenameSubmit(c.id)}
                      onKeyDown={(e) => e.key === 'Enter' && void handleRenameSubmit(c.id)}
                      onClick={(e) => e.stopPropagation()}
                      className="flex-1 bg-white dark:bg-slate-950 border border-blue-500 rounded px-1.5 py-0.5 text-xs"
                    />
                  ) : (
                    <span className="flex-1 truncate">{c.title}</span>
                  )}
                  <button
                    type="button"
                    aria-label="Rename conversation"
                    onClick={(e) => {
                      e.stopPropagation();
                      setRenamingId(c.id);
                      setRenameText(c.title);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 hover:text-blue-600"
                  >
                    <Edit3 className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete conversation"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDeleteConversation(c.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-600"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))
            )}
          </div>
        </aside>

        {/* Main Chat Area */}
        <div className="flex-1 flex flex-col min-w-0 bg-[#FAFAFB] dark:bg-slate-950">
          {/* Extracted Intent Bar */}
          {Object.keys(detectedIntent).length > 0 && (
            <div className="px-5 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="text-slate-600 dark:text-slate-300 truncate">
                <span className="font-semibold text-slate-900 dark:text-white">Detected: </span>
                {Object.entries(detectedIntent)
                  .filter(([, v]) => v !== undefined && v !== null && v !== '')
                  .map(([k, v]) => `${k}: ${String(v)}`)
                  .join(' · ')}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={generatingOutput}
                  onClick={() => void executeIntentGeneration('questions')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-500 hover:bg-emerald-600 disabled:opacity-60 rounded-lg"
                >
                  <FileQuestion className="w-3.5 h-3.5" />
                  {generatingOutput ? 'Generating...' : 'Questions'}
                </button>
                <button
                  type="button"
                  disabled={generatingOutput}
                  onClick={() => void executeIntentGeneration('presentation')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-amber-500 hover:bg-amber-600 disabled:opacity-60 rounded-lg"
                >
                  <Presentation className="w-3.5 h-3.5" />
                  Slides
                </button>
              </div>
            </div>
          )}

          {/* Message Stream */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 max-w-4xl w-full mx-auto">
            {messages.length === 0 ? (
              <div className="py-10 space-y-6">
                <h2 className="font-display text-2xl font-bold bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 bg-clip-text text-transparent">
                  Ask in Hindi, English, or Hinglish
                </h2>
                <div className="grid sm:grid-cols-2 gap-3.5">
                  {STARTER_PROMPTS.map((p, idx) => {
                    const colors = [
                      'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/50 hover:border-emerald-400',
                      'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/50 hover:border-amber-400',
                      'bg-sky-50/70 dark:bg-sky-950/20 border-sky-200 dark:border-sky-900/50 hover:border-sky-400',
                      'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/50 hover:border-rose-400',
                    ];
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => void sendMessage(p)}
                        className={`p-4 text-left text-sm font-medium border rounded-2xl transition-all hover:-translate-y-0.5 ${colors[idx % colors.length]}`}
                      >
                        {p}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-2xl rounded-2xl px-4 py-3.5 text-sm leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-900 border border-indigo-100 dark:border-slate-800 text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{m.content}</p>
                    {m.role === 'assistant' && m.followUpSuggestions && m.followUpSuggestions.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
                        {m.followUpSuggestions.map((sug) => (
                          <button
                            key={sug}
                            type="button"
                            onClick={() => void sendMessage(sug)}
                            className="px-3 py-1.5 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 text-slate-700 dark:text-slate-200 rounded-lg transition-colors"
                          >
                            {sug}
                          </button>
                        ))}
                      </div>
                    )}
                    {m.role === 'assistant' && m.readyToGenerate && (
                      <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={generatingOutput}
                          onClick={() =>
                            void executeIntentGeneration(
                              m.actionType === 'presentation' ? 'presentation' : 'questions',
                            )
                          }
                          className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                        >
                          {generatingOutput
                            ? 'Generating & Saving...'
                            : m.actionType === 'presentation'
                              ? 'Generate Editable Presentation Now'
                              : 'Generate Question Set Now'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            {sending && (
              <div className="text-xs text-slate-500">VidyaDeck AI is analyzing your instructions...</div>
            )}
            {error && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}
          </div>

          {/* Composer */}
          <div className="p-4 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
            <div className="max-w-4xl mx-auto flex items-center gap-2">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleRegenerateLast()}
                  disabled={sending}
                  title="Regenerate last response"
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              )}
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void sendMessage()}
                placeholder="Type your topic or prompt..."
                className="flex-1 px-4 py-2.5 text-sm bg-indigo-50/40 dark:bg-slate-950 border border-indigo-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
              <button
                type="button"
                disabled={sending || !input.trim()}
                onClick={() => void sendMessage()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 hover:opacity-95 disabled:opacity-50 rounded-xl"
              >
                <Send className="w-4 h-4" />
                Send
              </button>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

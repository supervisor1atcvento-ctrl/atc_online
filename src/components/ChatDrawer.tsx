import React, { useEffect, useRef, useState } from 'react';
import { Send, X } from 'lucide-react';
import { ChatMessage, OnlineAvatar } from '../shared/types.ts';

interface ChatDrawerProps {
  selfUserId: string;
  avatars: OnlineAvatar[];
  globalMessages: ChatMessage[];
  privateMessages: ChatMessage[];
  onSendMessage: (content: string, type: 'global' | 'private', recipientId?: string) => void;
  onClose: () => void;
}

export const ChatDrawer: React.FC<ChatDrawerProps> = ({
  selfUserId,
  avatars,
  globalMessages,
  privateMessages,
  onSendMessage,
  onClose,
}) => {
  const [tab, setTab] = useState<'global' | 'private'>('global');
  const [recipientId, setRecipientId] = useState<string>('');
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  const peers = avatars.filter((a) => a.userId !== selfUserId);

  useEffect(() => {
    if (!recipientId && peers.length > 0) {
      setRecipientId(peers[0].userId);
    }
  }, [peers, recipientId]);

  const visibleMessages =
    tab === 'global'
      ? globalMessages
      : privateMessages.filter(
          (m) =>
            !recipientId ||
            (m.senderId === selfUserId && m.recipientId === recipientId) ||
            (m.senderId === recipientId && m.recipientId === selfUserId)
        );

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleMessages.length, tab]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    if (tab === 'private' && !recipientId) return;
    onSendMessage(draft.trim(), tab, tab === 'private' ? recipientId : undefined);
    setDraft('');
  };

  return (
    <aside className="w-full sm:w-96 bg-[#131922] border-l border-slate-800 flex flex-col h-full shrink-0">
      <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-white">Comunicación</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar chat"
          className="p-1 text-slate-400 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-2 border-b border-slate-800 grid grid-cols-2 gap-1 bg-[#0F141B]">
        <button
          type="button"
          onClick={() => setTab('global')}
          className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
            tab === 'global' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Chat Global (Burbujas)
        </button>
        <button
          type="button"
          onClick={() => setTab('private')}
          className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
            tab === 'private' ? 'bg-[#FF5500] text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Susurros 1 a 1
        </button>
      </div>

      {tab === 'private' && (
        <div className="px-3 py-2 border-b border-slate-800 bg-[#0F141B]">
          <label className="block text-xs text-slate-400 mb-1">Destinatario privado</label>
          <select
            value={recipientId}
            onChange={(e) => setRecipientId(e.target.value)}
            className="w-full px-2.5 py-1.5 bg-[#131922] border border-slate-700 rounded text-xs text-white focus:outline-none focus:border-red-500"
          >
            {peers.length === 0 ? (
              <option value="">No hay otros asesores conectados</option>
            ) : (
              peers.map((p) => (
                <option key={p.userId} value={p.userId}>
                  {p.displayName} ({p.role} · {p.email})
                </option>
              ))
            )}
          </select>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {visibleMessages.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-8">
            {tab === 'global'
              ? 'Escribe un mensaje global para mostrar una burbuja sobre tu avatar.'
              : 'Inicia una conversación privada 1 a 1.'}
          </p>
        ) : (
          visibleMessages.map((msg) => {
            const isSelf = msg.senderId === selfUserId;
            return (
              <div
                key={msg.id}
                className={`p-2.5 rounded-lg border text-xs ${
                  isSelf
                    ? 'bg-slate-800/70 border-slate-700 ml-6'
                    : 'bg-[#0F141B] border-slate-800 mr-6'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 mb-1">
                  <span className="font-semibold text-slate-200 truncate">
                    {msg.senderName}
                    {msg.type === 'private' && msg.recipientName
                      ? ` → ${msg.recipientName}`
                      : ''}
                  </span>
                  <span className="font-mono tabular-nums shrink-0">
                    {new Date(msg.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="text-slate-100 break-words leading-relaxed">{msg.content}</p>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={handleSubmit} className="p-3 border-t border-slate-800 flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={
            tab === 'global' ? 'Mensaje al canal global...' : 'Susurro privado 1 a 1...'
          }
          maxLength={300}
          className="flex-1 px-3 py-2 bg-[#0B0F15] border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-red-500"
        />
        <button
          type="submit"
          disabled={tab === 'private' && !recipientId}
          aria-label="Enviar mensaje"
          className="px-3 py-2 bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white rounded-lg transition-colors"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </aside>
  );
};

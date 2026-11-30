'use client';

import { FormEvent, useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight, X } from 'lucide-react';
import { toast } from 'sonner';
import { getContent, Locale } from '@/lib/content';

export function ContactDialog({
  open,
  locale,
  onClose,
}: {
  open: boolean;
  locale: Locale;
  onClose: () => void;
}) {
  const t = getContent(locale);
  const reduce = useReducedMotion();
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const node = dialogRef.current;
    const frame = window.requestAnimationFrame(() => {
      node?.querySelector<HTMLElement>('input')?.focus();
    });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !node) return;
      const focusable = [...node.querySelectorAll<HTMLElement>('button, input, textarea')].filter(
        (el) => !el.hasAttribute('disabled'),
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const form = event.currentTarget;
    if (!form.reportValidity() || !name.trim() || !email.trim()) return;

    setSending(true);
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          message: message.trim(),
        }),
      });
      if (!response.ok) throw new Error('send failed');
      setName('');
      setEmail('');
      setMessage('');
      onCloseRef.current();
      toast.success(t.toastOkTitle, { description: t.toastOkText });
    } catch {
      toast.error(t.toastErrTitle, { description: t.toastErrText });
    } finally {
      setSending(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="mail-overlay"
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0 }}
          transition={{ duration: 0.2 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) onCloseRef.current();
          }}
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="mail-dialog"
            initial={reduce ? false : { opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button type="button" className="mail-close" onClick={() => onCloseRef.current()} aria-label={t.formClose}>
              <X size={18} />
            </button>
            <p className="eyebrow">{t.formKicker}</p>
            <h3 id={titleId}>{t.formTitle}</h3>
            <p className="mail-lead">{t.formText}</p>
            <form onSubmit={onSubmit} noValidate={false}>
              <label className="mail-field">
                <span>
                  {t.formName}
                  <i aria-hidden="true">*</i>
                </span>
                <input
                  name="name"
                  type="text"
                  required
                  autoComplete="name"
                  maxLength={80}
                  placeholder={t.formNamePh}
                  value={name}
                  disabled={sending}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <label className="mail-field">
                <span>
                  {t.formEmail}
                  <i aria-hidden="true">*</i>
                </span>
                <input
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  maxLength={254}
                  placeholder={t.formEmailPh}
                  value={email}
                  disabled={sending}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
              <label className="mail-field">
                <span>{t.formMessage}</span>
                <textarea
                  name="message"
                  rows={4}
                  maxLength={4000}
                  placeholder={t.formMessagePh}
                  value={message}
                  disabled={sending}
                  onChange={(event) => setMessage(event.target.value)}
                />
              </label>
              <div className="mail-actions">
                <button type="button" className="mail-cancel" onClick={() => onCloseRef.current()} disabled={sending}>
                  {t.formCancel}
                </button>
                <button type="submit" className="button button-lime" disabled={sending}>
                  {sending ? t.formSending : t.formSend}
                  <ArrowUpRight size={18} />
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

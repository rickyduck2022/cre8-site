import { useCallback, useEffect, useId, useLayoutEffect, useRef, type FormEvent, type ReactNode } from "react";
import { Send } from "@craft/icons";
import { Button } from "../../atoms/Button/Button";
import "../Molecules.css";
import "./ChatComposer.css";

export interface ChatComposerProps {
  recipientName: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  disabled?: boolean;
  readOnly?: boolean;
  actions?: ReactNode;
}

export function ChatComposer({
  disabled = false,
  readOnly = false,
  onChange,
  onSubmit,
  recipientName,
  value,
  actions,
}: ChatComposerProps) {
  const messageId = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const resize = useCallback(() => {
    if (!input.current) return;
    input.current.style.height = "auto";
    input.current.style.height = `${input.current.scrollHeight + input.current.offsetHeight - input.current.clientHeight}px`;
  }, []);
  useLayoutEffect(resize, [value, resize]);
  useEffect(() => {
    let width = input.current?.clientWidth;
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(() => {
      if (input.current?.clientWidth !== width) { width = input.current?.clientWidth; resize(); }
    });
    if (input.current) observer?.observe(input.current);
    window.addEventListener("resize", resize);
    return () => { observer?.disconnect(); window.removeEventListener("resize", resize); };
  }, [resize]);
  return (
    <form className="chat-compose" onSubmit={onSubmit}>
      <label className="sr-only" htmlFor={messageId}>
        Message {recipientName}
      </label>
      <textarea
        ref={input}
        rows={1}
        id={messageId}
        maxLength={2000}
        readOnly={readOnly}
        onChange={(event) => onChange(event.currentTarget.value)}
        placeholder="Write a message..."
        value={value}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
          event.preventDefault();
          if (!disabled && !readOnly && value.trim()) event.currentTarget.form?.requestSubmit();
        }}
      />
      <div className="chat-compose__actions">
      {actions}
      <Button social
        actionDomain="general"
        aria-label="Send message"
        className="chat-compose__send"
        disabled={disabled || readOnly || !value.trim()}
        hideLabelOnMobile
        leadingIcon={<Send />}
        size="small"
        type="submit"
      >
        Send
      </Button>
      </div>
    </form>
  );
}

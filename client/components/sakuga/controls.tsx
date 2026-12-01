"use client";

import { createElement, useEffect, useRef } from "react";

type ElementAttrs = Record<string, string | number | undefined | null>;

/**
 * Connects a Sakuga custom element to React explicitly.
 *
 * Two things are done by hand because React does not do them for custom elements:
 * - Attributes are set with setAttribute, so the element's own CSS and observedAttributes see them.
 *   (React would assign a JS property instead, which a custom element does not mirror to an attribute.)
 * - The `change` event is attached with addEventListener, so the newest handler is always called.
 */
function useSakuga<T>(
  attrs: ElementAttrs,
  handler: (detail: T) => void,
): React.RefObject<HTMLElement | null> {
  const ref = useRef<HTMLElement | null>(null);
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  const attrsRef = useRef(attrs);
  attrsRef.current = attrs;

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<T>).detail;
      if (detail !== undefined) handlerRef.current(detail);
    };
    element.addEventListener("change", listener);
    return () => element.removeEventListener("change", listener);
  }, []);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    for (const [name, value] of Object.entries(attrsRef.current)) {
      if (value === undefined || value === null) element.removeAttribute(name);
      else element.setAttribute(name, String(value));
    }
  });

  return ref;
}

type Common = { className?: string };

export function SakugaTrack({
  tracked,
  busy,
  label = "Track",
  onChange,
  className,
}: Common & {
  tracked: boolean;
  busy?: boolean;
  label?: string;
  onChange: (tracked: boolean) => void;
}) {
  const ref = useSakuga<{ tracked: boolean }>(
    { tracked: tracked ? "" : undefined, busy: busy ? "" : undefined, label },
    (detail) => onChange(detail.tracked),
  );
  return createElement("sakuga-track", { ref, className });
}

export function SakugaStatus({
  value,
  busy,
  onChange,
  className,
}: Common & {
  value: string;
  busy?: boolean;
  onChange: (status: string) => void;
}) {
  const ref = useSakuga<{ status: string }>(
    { value, busy: busy ? "" : undefined },
    (detail) => onChange(detail.status),
  );
  return createElement("sakuga-status", { ref, className });
}

export function SakugaStepper({
  value,
  max,
  busy,
  onChange,
  className,
}: Common & {
  value: number;
  max?: number | null;
  busy?: boolean;
  onChange: (value: number) => void;
}) {
  const ref = useSakuga<{ value: number }>(
    { value, max: max ?? undefined, busy: busy ? "" : undefined },
    (detail) => {
      if (typeof detail.value === "number") onChange(detail.value);
    },
  );
  return createElement("sakuga-stepper", { ref, className });
}

export function SakugaSearch({
  placeholder,
  busy,
  onSearch,
  className,
}: Common & {
  placeholder?: string;
  busy?: boolean;
  onSearch: (value: string) => void;
}) {
  const ref = useSakuga<{ value: string }>(
    { placeholder, busy: busy ? "" : undefined },
    (detail) => {
      if (detail.value) onSearch(detail.value);
    },
  );
  return createElement("sakuga-search", { ref, className });
}

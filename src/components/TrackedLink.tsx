"use client";

import type { AnchorHTMLAttributes } from "react";
import { trackClick } from "@/lib/track";

type TrackedLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
  trackLabel: string;
};

export function TrackedLink({
  trackLabel,
  onClick,
  children,
  ...props
}: TrackedLinkProps) {
  return (
    <a
      {...props}
      onClick={(event) => {
        trackClick(trackLabel);
        onClick?.(event);
      }}
    >
      {children}
    </a>
  );
}

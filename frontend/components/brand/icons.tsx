import type { SVGProps } from "react";

/*
 * Studere's own icons for the things that carry the product's identity:
 * navigation, the parts of a session, Stude, the AI mark and the ways to
 * bring in a class. One drawing rule: a 24px grid, a 1.7px ink line with
 * round ends, and one highlighter stroke (`--c-icon-accent`) behind the part
 * that matters, the way you mark a notebook. Universal controls (close,
 * chevrons, check, spinner) stay as lucide glyphs: people read those by
 * shape, not by brand.
 *
 * Same API as lucide: size with className (h-4 w-4), colour with text-*.
 */

type IconProps = SVGProps<SVGSVGElement>;

function Icon({ children, ...props }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

/** The highlighter stroke, drawn under the line work. */
function Mark({ d }: { d: string }) {
  return <path d={d} fill="var(--c-icon-accent)" stroke="none" />;
}

export function IconHome(props: IconProps) {
  return (
    <Icon {...props}>
      <Mark d="M6.6 12.9 17.6 12.3l.2 3.7-11 .6Z" />
      <path d="M3.8 11 12 4.2l8.2 6.8" />
      <path d="M6 9.6v10h12v-10" />
      <path d="M10 19.6v-4.8h4v4.8" />
    </Icon>
  );
}

export function IconLibrary(props: IconProps) {
  return (
    <Icon {...props}>
      <Mark d="M3.8 11.6 20.4 10.8l.2 3.4-16.6.8Z" />
      <rect x="4.8" y="4.6" width="3.4" height="15" rx="0.6" />
      <rect x="9.3" y="4.6" width="3.4" height="15" rx="0.6" />
      <path d="m14.4 6.2 3.2-.9 3.7 13.6-3.2.9Z" />
    </Icon>
  );
}

export function IconUpcoming(props: IconProps) {
  return (
    <Icon {...props}>
      <Mark d="M12.6 13.2h4.6v3.9h-4.6Z" />
      <rect x="4.2" y="6.2" width="15.6" height="13.6" rx="1.6" />
      <path d="M8.4 4.2v3.6M15.6 4.2v3.6M4.2 10.4h15.6" />
    </Icon>
  );
}

export function IconStarred(props: IconProps) {
  return (
    <Icon {...props}>
      <Mark d="M4.6 13.3 19.6 12.4l.3 4.4-15 .9Z" />
      <path d="m12 3.9 2.5 5.1 5.6.8-4 3.9.9 5.6L12 16.7l-5 2.6.9-5.6-4-3.9 5.6-.8Z" />
    </Icon>
  );
}

export function IconStats(props: IconProps) {
  return (
    <Icon {...props}>
      <Mark d="M4.6 12.4 19.4 11.6l.2 3.8-14.8.8Z" />
      <path d="M4 19.6h16" />
      <path d="M7 16.6v-4.2M12 16.6V7.2M17 16.6v-6.4" />
    </Icon>
  );
}

export function IconIntegrations(props: IconProps) {
  return (
    <Icon {...props}>
      <Mark d="M8.2 9.8h7.6v4.4H8.2Z" />
      <path d="M9 3.8v4M15 3.8v4" />
      <path d="M6.8 7.8h10.4v3.6a5.2 5.2 0 0 1-10.4 0Z" />
      <path d="M12 16.6v3.6" />
    </Icon>
  );
}

export function IconSummary(props: IconProps) {
  return (
    <Icon {...props}>
      <Mark d="m7.9 12.7 8.4-.4.1 2.9-8.4.4Z" />
      <path d="M6 3.6h8.4L18 7.2v13.2H6Z" />
      <path d="M14.4 3.6v3.6H18" />
      <path d="M8.6 10.6h6.8M8.6 14h6.8M8.6 17.4h4.2" />
    </Icon>
  );
}

export function IconQuiz(props: IconProps) {
  return (
    <Icon {...props}>
      <Mark d="M5.8 12.4h12.6v4.2H5.8Z" />
      <rect x="4.2" y="4.2" width="15.6" height="15.6" rx="2" />
      <circle cx="8.4" cy="9" r="1.5" />
      <path d="M11.4 9h5.4" />
      <path d="m7.3 14.5 1 1 1.9-2" />
      <path d="M11.4 14.5h5.4" />
    </Icon>
  );
}

export function IconFlashcards(props: IconProps) {
  return (
    <Icon {...props}>
      <Mark d="M6.4 12.2h8.8v3.2H6.4Z" />
      <path d="M8 4.4h10.6a1.4 1.4 0 0 1 1.4 1.4v9.4" />
      <rect x="4" y="7.6" width="13" height="12" rx="1.4" />
    </Icon>
  );
}

export function IconMindMap(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="2.8" fill="var(--c-icon-accent)" />
      <path d="M9.8 10.2 6.6 7.4M14.2 10.2l3.2-2.8M9.8 13.8l-3.2 2.8M14.2 13.8l3.2 2.8" />
      <circle cx="5.4" cy="6.2" r="1.7" />
      <circle cx="18.6" cy="6.2" r="1.7" />
      <circle cx="5.4" cy="17.8" r="1.7" />
      <circle cx="18.6" cy="17.8" r="1.7" />
    </Icon>
  );
}

export function IconTasks(props: IconProps) {
  return (
    <Icon {...props}>
      <Mark d="M9.4 10.4 19.7 10l.2 3.3-10.3.4Z" />
      <path d="m4.4 6.4 1.2 1.2 2.2-2.4" />
      <path d="M10.4 6.4h9.2M10.4 12h8.4M10.4 17.6h6" />
      <rect x="4.2" y="10.6" width="3" height="3" rx="0.6" />
      <rect x="4.2" y="16.2" width="3" height="3" rx="0.6" />
    </Icon>
  );
}

export function IconInsights(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="10" r="4.6" fill="var(--c-icon-accent)" stroke="none" />
      <path d="M9.4 15.2a5.8 5.8 0 1 1 5.2 0c-.6.4-.8 1-.8 1.6v.6h-3.6v-.6c0-.6-.2-1.2-.8-1.6Z" />
      <path d="M10.2 20.4h3.6" />
    </Icon>
  );
}

export function IconNotes(props: IconProps) {
  return (
    <Icon {...props}>
      <Mark d="m9.2 2.9 5.8.3-.2 3.3-5.8-.3Z" />
      <path d="M5 5.2h14v9.4l-4.8 4.8H5Z" />
      <path d="M14.2 19.4v-4.8H19" />
      <path d="M8 10h8M8 13h5" />
    </Icon>
  );
}

/** Stude, the tutor: a speech bubble with the logo's voice wave in it. */
export function IconStude(props: IconProps) {
  return (
    <Icon {...props}>
      <Mark d="M7 9.2h10v3.8H7Z" />
      <path d="M5.2 4.8h13.6a1.4 1.4 0 0 1 1.4 1.4v8.6a1.4 1.4 0 0 1-1.4 1.4h-6.6L8 19.6v-3.4H5.2a1.4 1.4 0 0 1-1.4-1.4V6.2a1.4 1.4 0 0 1 1.4-1.4Z" />
      <path d="M7.6 11.2c.8-1.8 1.6-1.8 2.2 0s1.4 1.8 2.2 0 1.4-1.8 2.2 0 1.2 1.2 2.2.2" />
    </Icon>
  );
}

/** What the AI made: a highlighter and the line it just drew. */
export function IconAI(props: IconProps) {
  return (
    <Icon {...props}>
      <Mark d="M3.6 18.4 13.4 17.8l.2 3-9.8.6Z" />
      <path d="m13.6 4.2 5.2 5.2-7.6 7.6-5.2-5.2Z" />
      <path d="m6 11.8-1.6 4.6 2.2 2.2 4.6-1.6" />
      <path d="M11.2 6.6l5.2 5.2" />
    </Icon>
  );
}

export function IconRecord(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="9.4" y="3.6" width="5.2" height="10" rx="2.6" fill="var(--c-icon-accent)" />
      <path d="M6.4 10.8a5.6 5.6 0 0 0 11.2 0" />
      <path d="M12 16.4v3.8M9 20.2h6" />
    </Icon>
  );
}

export function IconUpload(props: IconProps) {
  return (
    <Icon {...props}>
      <Mark d="M4.4 17.4 19.6 16.8l.2 3.4-15.2.6Z" />
      <path d="M4.6 14.8v4.8h14.8v-4.8" />
      <path d="M12 14.4V4.6M8.2 8.4 12 4.6l3.8 3.8" />
    </Icon>
  );
}

/** A photo of the board: a whiteboard on its stand with a marked line. */
export function IconBoard(props: IconProps) {
  return (
    <Icon {...props}>
      <Mark d="m6 7.9 7.6-.4.2 2.8-7.6.4Z" />
      <rect x="3.4" y="4.6" width="17.2" height="11.2" rx="1.2" />
      <path d="M6.6 9.2h6.4M6.6 12.4h9.2" />
      <path d="m8.2 15.8-2 4.2M15.8 15.8l2 4.2" />
    </Icon>
  );
}

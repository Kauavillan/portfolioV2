import type { IconType } from "react-icons";
import { FaGithub, FaLinkedin } from "react-icons/fa";
import { FaAppStore } from "react-icons/fa6";
import { BsBoxArrowUpRight } from "react-icons/bs";
import { GrClose } from "react-icons/gr";
import { IoMdMail } from "react-icons/io";
import { IoLogoGooglePlaystore, IoSend } from "react-icons/io5";

// Only the icons the site actually draws: every entry here ships in the bundle.
// (The technology chips are plain text, so there are no technology logos.)
export const ICON_MAP = {
  github: FaGithub,
  linkedin: FaLinkedin,
  close: GrClose,
  mail: IoMdMail,
  redirect: BsBoxArrowUpRight,
  googlePlay: IoLogoGooglePlaystore,
  appStore: FaAppStore,
  send: IoSend,
} as const satisfies Record<string, IconType>;

export type AcceptedIconNames = keyof typeof ICON_MAP;

interface Props {
  name: AcceptedIconNames;
  width?: number;
  height?: number;
  className?: string;
}

/** Decorative icon (`aria-hidden`): the text next to it carries the meaning. */
export function IconsProvider({ name, width = 24, height = 24, className }: Props) {
  const Icon = ICON_MAP[name];
  return <Icon style={{ width, height }} className={className} aria-hidden="true" focusable="false" />;
}

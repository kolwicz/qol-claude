import { create } from "zustand";
import type { ReactNode } from "react";

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onClick?: () => void;
  danger?: boolean;
  submenu?: MenuItem[];
  divider?: boolean;
}

interface PromptState {
  title: string;
  initial: string;
  confirm: string;
  onSubmit: (v: string) => void;
}

interface UI {
  menu: { x: number; y: number; items: MenuItem[] } | null;
  prompt: PromptState | null;
  openMenu(e: { clientX: number; clientY: number }, items: MenuItem[]): void;
  closeMenu(): void;
  openPrompt(p: PromptState): void;
  closePrompt(): void;
}

export const useUI = create<UI>()((set) => ({
  menu: null,
  prompt: null,
  openMenu: (e, items) => set({ menu: { x: e.clientX, y: e.clientY, items } }),
  closeMenu: () => set({ menu: null }),
  openPrompt: (p) => set({ prompt: p }),
  closePrompt: () => set({ prompt: null }),
}));

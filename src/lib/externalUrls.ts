/// <reference types="vite/client" />

const DEFAULT_SKILLPASSPORT_URL = "https://skillpassport.rareminds.in/";

export const SKILLPASSPORT_URL =
  (import.meta.env.VITE_SKILLPASSPORT_URL as string | undefined)?.trim() ||
  DEFAULT_SKILLPASSPORT_URL;

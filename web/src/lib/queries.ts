"use client";

import { useQuery } from "@tanstack/react-query";
import { api, type Period } from "./api";

export const useMe = () => useQuery({ queryKey: ["me"], queryFn: api.me });
export const useScores = () => useQuery({ queryKey: ["scores"], queryFn: api.scores });
export const useBoard = (period: Period) =>
  useQuery({ queryKey: ["board", period], queryFn: () => api.board(period), placeholderData: (previous) => previous });

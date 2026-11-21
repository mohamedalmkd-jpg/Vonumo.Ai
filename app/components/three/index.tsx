"use client";
import dynamic from "next/dynamic";

// three.js wird erst nach dem ersten Rendern geladen – die Seite steht sofort.
export const Stage = dynamic(() => import("./Stage"), { ssr: false });
export const FlightScene = dynamic(() => import("./FlightScene"), { ssr: false });

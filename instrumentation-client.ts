// Runs in the browser before the app becomes interactive (Next.js). It only
// schedules analytics; posthog-js itself loads once the page is idle.
import { initAnalytics } from "@/lib/analytics";

initAnalytics();

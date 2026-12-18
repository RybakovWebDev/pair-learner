import Page, { matchMadnessMetadata } from "@/site/pages/match-madness-alternative";

export const metadata = matchMadnessMetadata("en");

export default function English() {
  return <Page lang='en' />;
}

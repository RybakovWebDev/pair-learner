import Page, { editMetadata } from "@/site/pages/edit";

export const metadata = editMetadata("en");

export default function English() {
  return <Page lang='en' />;
}

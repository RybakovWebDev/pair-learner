import Page, { accountMetadata } from "@/site/pages/account";

export const metadata = accountMetadata("en");

export default function English() {
  return <Page lang='en' />;
}

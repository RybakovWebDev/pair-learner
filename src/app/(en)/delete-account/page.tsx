import Page, { deleteAccountMetadata } from "@/site/pages/delete-account";

export const metadata = deleteAccountMetadata("en");

export default function English() {
  return <Page lang='en' />;
}

export interface AppleSignInConfig {
  clientId: string;
  scope: string;
  redirectURI: string;
  nonce: string;
  usePopup: boolean;
}

declare global {
  interface Window {
    AppleID?: {
      auth: {
        init: (config: AppleSignInConfig) => void;
        /** Rejects with `{ error: "popup_closed_by_user" }` and the like. */
        signIn: () => Promise<{ authorization: { id_token: string } }>;
      };
    };
  }
}

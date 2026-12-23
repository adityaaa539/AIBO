import { requireOptionalNativeModule } from 'expo';

export interface NativeGoogleSignIn {
  /** Rejects with the code CANCELLED, NO_ACCOUNT, NO_GOOGLE or FAILED. */
  signIn(webClientId: string): Promise<{ idToken: string; nonce: string }>;
  signOut(): Promise<void>;
}

/** Null where there is no such module, for example on iOS. */
export default requireOptionalNativeModule<NativeGoogleSignIn>('AiboGoogleSignIn');

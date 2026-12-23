package com.adityaaa539.aibo.googlesignin

import android.content.Context
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.GetCredentialProviderConfigurationException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.security.MessageDigest
import java.security.SecureRandom

private class SignInException(code: String, cause: Exception) :
  CodedException(code, cause.message, cause)

private fun ByteArray.toHex() = joinToString("") { "%02x".format(it) }

/** "Sign in with Google" with Android's Credential Manager. */
class GoogleSignInModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("AiboGoogleSignIn")

    AsyncFunction("signIn") Coroutine { webClientId: String ->
      val activity = appContext.currentActivity ?: throw Exceptions.MissingActivity()

      // Google puts the hash into the token. Only this app knows the nonce that belongs to it,
      // so a token stolen from somewhere else cannot be used to sign in.
      val nonce = ByteArray(32).also { SecureRandom().nextBytes(it) }.toHex()
      val hash = MessageDigest.getInstance("SHA-256").digest(nonce.toByteArray()).toHex()
      val option = GetSignInWithGoogleOption.Builder(webClientId).setNonce(hash).build()
      val request = GetCredentialRequest.Builder().addCredentialOption(option).build()

      val credential = try {
        CredentialManager.create(activity).getCredential(activity, request).credential
      } catch (e: GetCredentialException) {
        throw SignInException(
          when (e) {
            is GetCredentialCancellationException -> "CANCELLED"
            is NoCredentialException -> "NO_ACCOUNT"
            is GetCredentialProviderConfigurationException -> "NO_GOOGLE"
            else -> "FAILED"
          },
          e
        )
      }
      val idToken = try {
        GoogleIdTokenCredential.createFrom(credential.data).idToken
      } catch (e: Exception) {
        throw SignInException("FAILED", e)
      }
      return@Coroutine mapOf("idToken" to idToken, "nonce" to nonce)
    }

    AsyncFunction("signOut") Coroutine { ->
      CredentialManager.create(context).clearCredentialState(ClearCredentialStateRequest())
    }
  }
}

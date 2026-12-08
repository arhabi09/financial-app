package com.naufal.financialapp;

import androidx.core.content.ContextCompat;
import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

@CapacitorPlugin(name = "AndroidGoogleAuth")
public class AndroidGoogleAuthPlugin extends Plugin {
    @PluginMethod
    public void getIdToken(PluginCall call) {
        int resource = getContext().getResources().getIdentifier(
            "default_web_client_id", "string", getContext().getPackageName()
        );
        if (resource == 0) {
            call.reject("Google is not configured for this Android build.", "GOOGLE_NOT_CONFIGURED");
            return;
        }

        String clientId = getContext().getString(resource);
        GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(clientId).build();
        GetCredentialRequest request = new GetCredentialRequest.Builder().addCredentialOption(option).build();

        CredentialManager.create(getActivity()).getCredentialAsync(
            getActivity(), request, null, ContextCompat.getMainExecutor(getActivity()),
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override
                public void onResult(GetCredentialResponse response) {
                    Credential credential = response.getCredential();
                    if (!(credential instanceof CustomCredential) ||
                        !GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
                        call.reject("Unexpected Google credential.", "GOOGLE_CREDENTIAL_FAILED");
                        return;
                    }
                    try {
                        String token = GoogleIdTokenCredential.createFrom(credential.getData()).getIdToken();
                        JSObject result = new JSObject();
                        result.put("idToken", token);
                        call.resolve(result);
                    } catch (Exception error) {
                        call.reject("Invalid Google credential.", "GOOGLE_CREDENTIAL_FAILED");
                    }
                }

                @Override
                public void onError(GetCredentialException error) {
                    if (error instanceof GetCredentialCancellationException) {
                        call.reject("Google sign-in cancelled.", "GOOGLE_CANCELLED");
                    } else if (error instanceof NoCredentialException) {
                        call.reject("No Google account available.", "GOOGLE_NO_ACCOUNT");
                    } else {
                        call.reject("Google credential request failed.", "GOOGLE_CREDENTIAL_FAILED");
                    }
                }
            }
        );
    }

    @PluginMethod
    public void clearCredentialState(PluginCall call) {
        CredentialManager.create(getContext()).clearCredentialStateAsync(
            new ClearCredentialStateRequest(), null, ContextCompat.getMainExecutor(getContext()),
            new CredentialManagerCallback<Void, ClearCredentialException>() {
                @Override
                public void onResult(Void result) {
                    call.resolve();
                }

                @Override
                public void onError(ClearCredentialException error) {
                    call.reject("Could not clear Android credential state.");
                }
            }
        );
    }
}

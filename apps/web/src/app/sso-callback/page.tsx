import { AuthenticateWithRedirectCallback } from '@clerk/nextjs';

export default function SsoCallback() {
  return (
    <div style={{ minHeight: '100dvh', background: '#0B0E0A' }}>
      <AuthenticateWithRedirectCallback
        continueSignUpUrl="/sign-up?continuar=1"
        signInFallbackRedirectUrl="/app"
        signUpFallbackRedirectUrl="/bienvenida"
      />
    </div>
  );
}

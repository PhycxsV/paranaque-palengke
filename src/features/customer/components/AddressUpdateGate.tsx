import { Link, useLocation } from 'react-router-dom'
import { MapPin } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useCustomerProfileStore } from '@/stores/customer-profile-store'
import { useAuthStore } from '@/stores/auth-store'

/**
 * One-time full-screen lock until the customer has a valid Parañaque address.
 * Accounts page stays reachable so they can complete the update.
 */
export function AddressUpdateGate({ children }: { children: React.ReactNode }) {
  const location = useLocation()
  const authenticated = useAuthStore((s) => Boolean(s.jwt && s.user))
  const role = useAuthStore((s) => s.user?.role)
  const addressReady = useCustomerProfileStore((s) => s.profile.addressReady)

  const onAccountsPage = location.pathname.startsWith('/customer/profile')
  const mustLock =
    authenticated &&
    role === 'customer' &&
    !addressReady &&
    !onAccountsPage

  if (!mustLock) return children

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-primary-deep/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-border bg-warm-white p-6 shadow-[var(--shadow-lift)]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-lime-50 text-primary ring-1 ring-lime/40">
          <MapPin className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-center font-display text-xl font-extrabold text-primary-deep">
          System update
        </h2>
        <p className="mt-2 text-center text-sm text-muted">
          Please update your Parañaque address in the Accounts page. Deliveries
          are limited to Parañaque City only. This is a one-time update.
        </p>
        <Button asChild className="mt-6 w-full">
          <Link to="/customer/profile">Update address in Accounts</Link>
        </Button>
      </div>
    </div>
  )
}

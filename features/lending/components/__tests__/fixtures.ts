import type { Id } from '@/convex/_generated/dataModel'
import type { IncomingRequest, MyRequest } from '@/convex/loans'
import type { MyListing, PublicTool, ToolDetail, ToolSummary } from '@/convex/tools'

export const toolId = (n: number) => `jd7f3c2kx0b9q8w1m6v5n4p3r2s1t0a${n}` as Id<'tools'>
export const loanId = (n: number) => `kx0b9q8w1m6v5n4p3r2s1t0ajd7f3c2${n}` as Id<'loans'>

export const drill: PublicTool = {
  _id: toolId(1),
  name: 'Cordless drill',
  category: 'power_tools',
  imageUrl: 'https://happy-otter-123.convex.cloud/api/storage/abc',
}

export const rake: PublicTool = {
  _id: toolId(2),
  name: 'Leaf rake',
  category: 'garden',
  imageUrl: null,
}

export const drillSummary: ToolSummary = {
  ...drill,
  condition: 'good',
  description: 'Two batteries, charger included.',
  availability: 'available',
  isMine: false,
}

export const rakeSummary: ToolSummary = {
  ...rake,
  condition: 'worn',
  description: 'Bent tine, still rakes.',
  availability: 'on_loan',
  isMine: true,
}

export const drillDetail: ToolDetail = {
  ...drillSummary,
  ownerName: 'Alice Neighbor',
  ownerTrusted: false,
  myPendingRequest: null,
  canEdit: false,
  canRemove: false,
}

export const myListing: MyListing = { ...rakeSummary, availability: 'available', pendingRequestCount: 2 }

export const myRequest: MyRequest = {
  _id: loanId(1),
  status: 'pending',
  startDate: '2027-03-04',
  endDate: '2027-03-08',
  toolId: toolId(1),
  toolName: 'Cordless drill',
  toolCategory: 'power_tools',
  imageUrl: null,
  ownerName: 'Alice Neighbor',
  ownerTrusted: false,
  lastAutomation: null,
}

export const incoming = (status: IncomingRequest['status'], n: number): IncomingRequest => ({
  _id: loanId(n),
  status,
  startDate: '2027-03-04',
  endDate: '2027-03-08',
  toolId: toolId(2),
  toolName: `Leaf rake ${n}`,
  borrowerName: `Borrower ${n}`,
  lastAutomation: null,
})

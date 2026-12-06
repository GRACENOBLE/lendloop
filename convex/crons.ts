import { cronJobs } from 'convex/server'
import { internal } from './_generated/api'

const crons = cronJobs()

// Uploads never attached to a listing (cancelled forms, replaced photos) would stay in storage forever.
crons.interval('sweep orphan uploads', { hours: 6 }, internal.files.sweepOrphanUploads, {})

export default crons

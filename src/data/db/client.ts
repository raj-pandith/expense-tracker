import { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import * as schema from './schema';

export type AppDatabase = BaseSQLiteDatabase<'sync', unknown, typeof schema>;

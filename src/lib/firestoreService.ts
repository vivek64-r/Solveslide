import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import type {
  BookChapterDoc,
  ConversationDoc,
  PlatformConfig,
  PresentationDoc,
  QuestionBankItemDoc,
  QuestionSetDoc,
  SlideTemplate,
  UploadedDocRecord,
  UserProfileDoc,
} from '../types/canonical.ts';
import { DEFAULT_PLATFORM_CONFIG } from '../data/platformConfig.ts';

export function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Recursively removes `undefined` fields and wraps nested arrays (e.g. `tableRows: string[][]`)
 * so Firestore never rejects writes with "Unsupported field value: undefined" or "Nested arrays are not supported",
 * while preserving Firestore sentinels such as `serverTimestamp()`.
 */
function sanitizeForFirestore<T>(value: T, insideArray = false): T {
  if (Array.isArray(value)) {
    const cleaned = value
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item, true));
    if (insideArray) {
      return { __nestedArray: true, items: cleaned } as unknown as T;
    }
    return cleaned as unknown as T;
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        out[k] = sanitizeForFirestore(v, false);
      }
    }
    return out as T;
  }
  return value;
}

function hydrateFromFirestore<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => hydrateFromFirestore(item)) as unknown as T;
  }
  if (isPlainObject(value)) {
    if (value.__nestedArray === true && Array.isArray(value.items)) {
      return value.items.map((item) => hydrateFromFirestore(item)) as unknown as T;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = hydrateFromFirestore(v);
    }
    return out as T;
  }
  return value;
}

export async function ensureUserProfile(
  uid: string,
  email: string,
  displayName: string,
): Promise<UserProfileDoc> {
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfileDoc;
    }
    const isBootstrapAdmin = email === 'vivek64250@gmail.com';
    const profile: UserProfileDoc = {
      uid,
      email,
      displayName: displayName || email.split('@')[0] || 'Educator',
      institution: '',
      preferredLanguage: 'English',
      role: isBootstrapAdmin ? 'super_admin' : 'user',
      planId: isBootstrapAdmin ? 'institute' : 'free',
      credits: isBootstrapAdmin ? 5000 : 50,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profile);
    return { ...profile, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: { displayName?: string; institution?: string; preferredLanguage?: 'English' | 'Hindi' | 'Hinglish' },
): Promise<void> {
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, sanitizeForFirestore({
      ...updates,
      updatedAt: serverTimestamp(),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function deductUserCredits(
  uid: string,
  currentCredits: number,
  cost: number,
  operation: string,
  reason: string,
): Promise<number> {
  const safeCost = Math.max(0, Math.round(cost));
  const nextBalance = Math.max(0, currentCredits - safeCost);
  if (safeCost === 0) return currentCredits;

  const userRef = doc(db, 'users', uid);
  const txId = makeDocId('tx');
  const txRef = doc(db, 'creditTransactions', txId);

  try {
    await updateDoc(userRef, {
      credits: nextBalance,
      updatedAt: serverTimestamp(),
    });
    await setDoc(txRef, {
      ownerId: uid,
      amount: -safeCost,
      type: 'deduction',
      operation: operation.slice(0, 120),
      reason: reason.slice(0, 300),
      balanceAfter: nextBalance,
      createdAt: serverTimestamp(),
    });
    return nextBalance;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

// Presentations CRUD
export async function listPresentations(uid: string): Promise<PresentationDoc[]> {
  try {
    const q = query(
      collection(db, 'presentations'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...hydrateFromFirestore(d.data() as Omit<PresentationDoc, 'id'>) }));
  } catch {
    // Fallback if composite index is still building
    try {
      const q = query(collection(db, 'presentations'), where('ownerId', '==', uid), limit(50));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...hydrateFromFirestore(d.data() as Omit<PresentationDoc, 'id'>) }));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'presentations');
    }
  }
}

export async function getPresentationById(id: string): Promise<PresentationDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'presentations', id));
    if (!snap.exists()) return null;
    return { id: snap.id, ...hydrateFromFirestore(snap.data() as Omit<PresentationDoc, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `presentations/${id}`);
  }
}

export async function createPresentation(
  uid: string,
  data: Omit<PresentationDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeDocId('pres');
  try {
    await setDoc(doc(db, 'presentations', id), sanitizeForFirestore({
      ownerId: uid,
      title: data.title.slice(0, 200),
      subject: (data.subject || '').slice(0, 120),
      className: (data.className || '').slice(0, 60),
      language: (data.language || 'English').slice(0, 40),
      templateId: (data.templateId || 'tpl-ncert-chapter').slice(0, 128),
      aspectRatio: data.aspectRatio || '16:9',
      slideCount: data.slides.length,
      slides: data.slides.slice(0, 100),
      favorite: Boolean(data.favorite),
      status: data.status || 'draft',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }));
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `presentations/${id}`);
  }
}

export async function savePresentation(
  id: string,
  updates: Partial<Pick<PresentationDoc, 'title' | 'subject' | 'className' | 'language' | 'aspectRatio' | 'slides' | 'status'>>,
): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      ...updates,
      updatedAt: serverTimestamp(),
    };
    if (updates.slides) {
      payload.slideCount = updates.slides.length;
    }
    await updateDoc(doc(db, 'presentations', id), sanitizeForFirestore(payload));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `presentations/${id}`);
  }
}

export async function togglePresentationFavorite(id: string, favorite: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'presentations', id), {
      favorite,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `presentations/${id}`);
  }
}

export async function deletePresentation(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'presentations', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `presentations/${id}`);
  }
}

// Question Sets CRUD
export async function listQuestionSets(uid: string): Promise<QuestionSetDoc[]> {
  try {
    const q = query(collection(db, 'questionSets'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuestionSetDoc, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'questionSets');
  }
}

export async function createQuestionSet(
  uid: string,
  data: Omit<QuestionSetDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeDocId('qset');
  try {
    await setDoc(doc(db, 'questionSets', id), sanitizeForFirestore({
      ownerId: uid,
      title: data.title.slice(0, 200),
      mode: data.mode,
      className: (data.className || '').slice(0, 60),
      board: (data.board || '').slice(0, 80),
      subject: data.subject.slice(0, 120),
      chapter: (data.chapter || '').slice(0, 160),
      language: data.language.slice(0, 40),
      difficulty: (data.difficulty || 'Mixed').slice(0, 40),
      totalMarks: data.totalMarks || 0,
      durationMinutes: data.durationMinutes || 60,
      institutionName: (data.institutionName || '').slice(0, 160),
      instructions: (data.instructions || []).slice(0, 20),
      questions: data.questions.slice(0, 150),
      favorite: Boolean(data.favorite),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }));
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `questionSets/${id}`);
  }
}

export async function deleteQuestionSet(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'questionSets', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `questionSets/${id}`);
  }
}

// Question Bank CRUD
export async function listQuestionBank(uid: string): Promise<QuestionBankItemDoc[]> {
  try {
    const q = query(collection(db, 'questionBank'), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuestionBankItemDoc, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'questionBank');
  }
}

export async function addQuestionBankItem(
  uid: string,
  item: Omit<QuestionBankItemDoc, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeDocId('qbank');
  try {
    await setDoc(doc(db, 'questionBank', id), sanitizeForFirestore({
      ownerId: uid,
      questionText: item.questionText.slice(0, 4000),
      questionType: item.questionType.slice(0, 80),
      category: item.category,
      className: (item.className || '').slice(0, 60),
      subject: item.subject.slice(0, 120),
      chapter: (item.chapter || '').slice(0, 160),
      topic: (item.topic || '').slice(0, 160),
      difficulty: item.difficulty,
      language: item.language.slice(0, 40),
      marks: item.marks,
      options: (item.options || []).slice(0, 8),
      correctAnswer: (item.correctAnswer || '').slice(0, 2000),
      explanation: (item.explanation || '').slice(0, 4000),
      provenance: item.provenance,
      tags: (item.tags || []).slice(0, 10),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }));
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `questionBank/${id}`);
  }
}

export async function deleteQuestionBankItem(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'questionBank', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `questionBank/${id}`);
  }
}

// Custom Templates CRUD
export async function listUserTemplates(uid: string): Promise<SlideTemplate[]> {
  try {
    const q = query(collection(db, 'templates'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...hydrateFromFirestore(d.data() as Omit<SlideTemplate, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'templates');
  }
}

export async function listPublicTemplates(): Promise<SlideTemplate[]> {
  try {
    const q = query(collection(db, 'templates'), where('isPublic', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...hydrateFromFirestore(d.data() as Omit<SlideTemplate, 'id'>) }));
  } catch {
    return [];
  }
}

export async function saveUserTemplate(
  uid: string,
  tpl: Omit<SlideTemplate, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<string> {
  const id = existingId || makeDocId('tpl');
  try {
    if (existingId) {
      await updateDoc(doc(db, 'templates', id), sanitizeForFirestore({
        name: tpl.name.slice(0, 160),
        description: (tpl.description || '').slice(0, 600),
        domain: tpl.domain,
        category: tpl.category.slice(0, 80),
        aspectRatio: tpl.aspectRatio,
        isPublic: Boolean(tpl.isPublic),
        theme: tpl.theme,
        layouts: tpl.layouts.slice(0, 20),
        updatedAt: serverTimestamp(),
      }));
    } else {
      await setDoc(doc(db, 'templates', id), sanitizeForFirestore({
        ownerId: uid,
        name: tpl.name.slice(0, 160),
        description: (tpl.description || '').slice(0, 600),
        domain: tpl.domain,
        category: tpl.category.slice(0, 80),
        aspectRatio: tpl.aspectRatio,
        isPremium: Boolean(tpl.isPremium),
        isPublic: Boolean(tpl.isPublic),
        theme: tpl.theme,
        layouts: tpl.layouts.slice(0, 20),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }));
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `templates/${id}`);
  }
}

export async function deleteUserTemplate(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'templates', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `templates/${id}`);
  }
}

// Conversations CRUD
export async function listConversations(uid: string): Promise<ConversationDoc[]> {
  try {
    const q = query(collection(db, 'conversations'), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ConversationDoc, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'conversations');
  }
}

export async function upsertConversation(
  uid: string,
  conv: Omit<ConversationDoc, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isNew: boolean,
): Promise<void> {
  try {
    if (isNew) {
      await setDoc(doc(db, 'conversations', conv.id), sanitizeForFirestore({
        ownerId: uid,
        title: conv.title.slice(0, 200),
        messages: conv.messages.slice(0, 100),
        detectedIntent: conv.detectedIntent || {},
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }));
    } else {
      await updateDoc(doc(db, 'conversations', conv.id), sanitizeForFirestore({
        title: conv.title.slice(0, 200),
        messages: conv.messages.slice(0, 100),
        detectedIntent: conv.detectedIntent || {},
        updatedAt: serverTimestamp(),
      }));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${conv.id}`);
  }
}

export async function deleteConversation(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'conversations', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `conversations/${id}`);
  }
}

// Uploaded Docs
export async function saveUploadedDoc(
  uid: string,
  record: Omit<UploadedDocRecord, 'id' | 'ownerId' | 'createdAt'>,
): Promise<string> {
  const id = makeDocId('doc');
  try {
    await setDoc(doc(db, 'uploadedDocs', id), {
      ownerId: uid,
      fileName: record.fileName.slice(0, 240),
      mimeType: record.mimeType.slice(0, 120),
      sizeBytes: record.sizeBytes,
      pageCount: record.pageCount || 1,
      extractedText: record.extractedText.slice(0, 180000),
      uncertainSegments: (record.uncertainSegments || []).slice(0, 50),
      ocrUsed: Boolean(record.ocrUsed),
      status: record.status,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `uploadedDocs/${id}`);
  }
}

export async function listUploadedDocs(uid: string): Promise<UploadedDocRecord[]> {
  try {
    const q = query(collection(db, 'uploadedDocs'), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UploadedDocRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'uploadedDocs');
  }
}

// Downloads & Notifications
export async function logDownloadRecord(
  uid: string,
  entry: {
    title: string;
    format: 'PPTX' | 'PDF' | 'PPTX+PDF' | 'PAPER_PDF' | 'ANSWER_KEY_PDF';
    sourceType: 'presentation' | 'question_set';
    sourceId: string;
    aspectRatio?: string;
    qualityScore?: number;
  },
): Promise<void> {
  const id = makeDocId('dl');
  try {
    await setDoc(doc(db, 'downloads', id), {
      ownerId: uid,
      title: entry.title.slice(0, 200),
      format: entry.format,
      sourceType: entry.sourceType,
      sourceId: entry.sourceId.slice(0, 128),
      aspectRatio: entry.aspectRatio || '16:9',
      qualityScore: entry.qualityScore ?? 95,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `downloads/${id}`);
  }
}

export async function listDownloads(uid: string) {
  try {
    const q = query(collection(db, 'downloads'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'downloads');
  }
}

export async function listCreditTransactions(uid: string) {
  try {
    const q = query(collection(db, 'creditTransactions'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'creditTransactions');
  }
}

export async function createNotification(
  uid: string,
  title: string,
  body: string,
  category: 'generation' | 'export' | 'credits' | 'billing' | 'announcement',
): Promise<void> {
  const id = makeDocId('notif');
  try {
    await setDoc(doc(db, 'notifications', id), {
      ownerId: uid,
      title: title.slice(0, 160),
      body: body.slice(0, 500),
      category,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking notification failure
  }
}

export async function listNotifications(uid: string) {
  try {
    const q = query(collection(db, 'notifications'), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'notifications');
  }
}

export async function listActiveAnnouncements() {
  try {
    const q = query(collection(db, 'announcements'), where('active', '==', true), limit(10));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch {
    return [];
  }
}

export async function getPlatformConfig(): Promise<PlatformConfig> {
  try {
    const snap = await getDoc(doc(db, 'systemSettings', 'public_config'));
    if (snap.exists() && snap.data()?.value) {
      return { ...DEFAULT_PLATFORM_CONFIG, ...(snap.data().value as Partial<PlatformConfig>) };
    }
  } catch {
    // fallback to defaults
  }
  return DEFAULT_PLATFORM_CONFIG;
}

export async function submitContactMessage(data: {
  name: string;
  email: string;
  organization?: string;
  message: string;
}): Promise<void> {
  const id = makeDocId('contact');
  try {
    await setDoc(doc(db, 'contactMessages', id), {
      name: data.name.slice(0, 120),
      email: data.email.slice(0, 254),
      organization: (data.organization || '').slice(0, 160),
      message: data.message.slice(0, 3000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `contactMessages/${id}`);
  }
}

export async function createSupportTicket(
  uid: string,
  email: string,
  subject: string,
  message: string,
): Promise<void> {
  const id = makeDocId('ticket');
  try {
    await setDoc(doc(db, 'supportTickets', id), {
      ownerId: uid,
      email: email.slice(0, 254),
      subject: subject.slice(0, 200),
      message: message.slice(0, 4000),
      status: 'open',
      adminReply: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `supportTickets/${id}`);
  }
}

export async function listUserSupportTickets(uid: string) {
  try {
    const q = query(collection(db, 'supportTickets'), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'supportTickets');
  }
}

// Admin Operations (protected by Firestore isAdmin() rules)
export async function adminListCollection(colName: string, maxRows = 50) {
  try {
    const q = query(collection(db, colName), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

export async function adminWriteAuditLog(
  actorUid: string,
  actorEmail: string,
  action: string,
  details: string,
  targetId = '',
): Promise<void> {
  const id = makeDocId('audit');
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      actorUid,
      actorEmail,
      action: action.slice(0, 120),
      targetId: targetId.slice(0, 128),
      details: details.slice(0, 1000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `auditLogs/${id}`);
  }
}

export async function adminAdjustUser(
  actorUid: string,
  actorEmail: string,
  targetUid: string,
  updates: Partial<Pick<UserProfileDoc, 'credits' | 'role' | 'planId' | 'status'>>,
  reason: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), sanitizeForFirestore({
      ...updates,
      updatedAt: serverTimestamp(),
    }));
    if (typeof updates.credits === 'number') {
      await setDoc(doc(db, 'creditTransactions', makeDocId('tx')), {
        ownerId: targetUid,
        amount: updates.credits,
        type: 'admin_adjustment',
        operation: 'admin_credit_adjustment',
        reason: reason.slice(0, 300),
        balanceAfter: updates.credits,
        createdAt: serverTimestamp(),
      });
    }
    await adminWriteAuditLog(
      actorUid,
      actorEmail,
      'ADMIN_USER_UPDATE',
      `Updated user ${targetUid}: ${JSON.stringify(updates)}. Reason: ${reason}`,
      targetUid,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function adminSavePlatformConfig(
  actorUid: string,
  actorEmail: string,
  config: PlatformConfig,
): Promise<void> {
  try {
    await setDoc(doc(db, 'systemSettings', 'public_config'), sanitizeForFirestore({
      key: 'public_config',
      value: config,
      updatedAt: serverTimestamp(),
    }));
    await adminWriteAuditLog(
      actorUid,
      actorEmail,
      'UPDATE_PLATFORM_CONFIG',
      `Updated platform config (model=${config.aiModel}, maintenance=${config.maintenanceMode})`,
      'public_config',
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'systemSettings/public_config');
  }
}

export async function adminCreateAnnouncement(
  actorUid: string,
  actorEmail: string,
  title: string,
  message: string,
): Promise<void> {
  const id = makeDocId('ann');
  try {
    await setDoc(doc(db, 'announcements', id), {
      title: title.slice(0, 160),
      message: message.slice(0, 1000),
      active: true,
      createdAt: serverTimestamp(),
    });
    await adminWriteAuditLog(actorUid, actorEmail, 'CREATE_ANNOUNCEMENT', `Published: ${title}`, id);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `announcements/${id}`);
  }
}

export async function adminCreateCoupon(
  actorUid: string,
  actorEmail: string,
  code: string,
  discountPercent: number,
  maxRedemptions: number,
): Promise<void> {
  const id = makeDocId('cpn');
  try {
    await setDoc(doc(db, 'coupons', id), {
      code: code.toUpperCase().slice(0, 40),
      discountPercent,
      maxRedemptions,
      redeemedCount: 0,
      active: true,
      createdAt: serverTimestamp(),
    });
    await adminWriteAuditLog(actorUid, actorEmail, 'CREATE_COUPON', `Created coupon ${code} (${discountPercent}%)`, id);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `coupons/${id}`);
  }
}

export async function adminReplyTicket(
  actorUid: string,
  actorEmail: string,
  ticketId: string,
  reply: string,
  status: 'in_progress' | 'resolved',
): Promise<void> {
  try {
    await updateDoc(doc(db, 'supportTickets', ticketId), {
      adminReply: reply.slice(0, 4000),
      status,
      updatedAt: serverTimestamp(),
    });
    await adminWriteAuditLog(actorUid, actorEmail, 'REPLY_SUPPORT_TICKET', `Marked ${ticketId} as ${status}`, ticketId);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `supportTickets/${ticketId}`);
  }
}

// Book Chapters Library (Admin writes, all teachers read)
export async function listBookChapters(): Promise<BookChapterDoc[]> {
  try {
    const q = query(collection(db, 'bookChapters'), where('isPublic', '==', true), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BookChapterDoc, 'id'>) }));
  } catch {
    return [];
  }
}

export async function adminCreateBookChapter(
  actorUid: string,
  actorEmail: string,
  data: {
    board: string;
    className: string;
    subject: string;
    bookTitle?: string;
    chapterName: string;
    language: string;
    content: string;
    fileName?: string;
  },
): Promise<string> {
  const id = makeDocId('chap');
  try {
    await setDoc(doc(db, 'bookChapters', id), sanitizeForFirestore({
      board: data.board.trim().slice(0, 80) || 'CBSE / NCERT',
      className: data.className.trim().slice(0, 60) || 'Class 10',
      subject: data.subject.trim().slice(0, 120) || 'General',
      bookTitle: (data.bookTitle || '').trim().slice(0, 160),
      chapterName: data.chapterName.trim().slice(0, 200),
      language: data.language.trim().slice(0, 40) || 'Hindi',
      content: data.content.trim().slice(0, 115000),
      fileName: (data.fileName || '').trim().slice(0, 240),
      isPublic: true,
      createdBy: actorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }));
    await adminWriteAuditLog(
      actorUid,
      actorEmail,
      'ADD_BOOK_CHAPTER',
      `Added ${data.className} ${data.subject} - ${data.chapterName} (${data.board})`,
      id,
    );
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `bookChapters/${id}`);
  }
}

export async function adminDeleteBookChapter(
  actorUid: string,
  actorEmail: string,
  chapterId: string,
  label: string,
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'bookChapters', chapterId));
    await adminWriteAuditLog(actorUid, actorEmail, 'DELETE_BOOK_CHAPTER', `Deleted chapter ${label}`, chapterId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `bookChapters/${chapterId}`);
  }
}


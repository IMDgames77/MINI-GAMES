import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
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
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider } from './config';
import { handleFirestoreError, OperationType } from './errors';
import {
  createDefaultSaveData,
  mergeCloudAndLocalSave,
  sanitizeSaveData,
  type PlayerSaveData,
} from '../game/rules';

const LOCAL_STORAGE_KEY = 'ba6';

export interface LeaderboardRow {
  uid: string;
  displayName: string;
  sk: number;
  hat: number;
  xp: number;
  wins: number;
  goals: number;
  kills: number;
}

export function loadLocalSave(): PlayerSaveData {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return createDefaultSaveData();
    return sanitizeSaveData(JSON.parse(raw) as Partial<PlayerSaveData>);
  } catch {
    return createDefaultSaveData();
  }
}

export function persistLocalSave(data: PlayerSaveData): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors in restricted frames
  }
}

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function loadOrCreateCloudProfile(
  user: User,
  localData: PlayerSaveData
): Promise<PlayerSaveData> {
  const path = `players/${user.uid}`;
  const docRef = doc(db, 'players', user.uid);
  let snap;
  try {
    snap = await getDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const fallbackName = (user.displayName || 'بطل الفاصوليا').trim().slice(0, 40) || 'بطل الفاصوليا';

  if (!snap.exists()) {
    const initial = sanitizeSaveData(
      { ...localData, displayName: localData.displayName !== 'بطل الفاصوليا' ? localData.displayName : fallbackName },
      fallbackName
    );
    const batch = writeBatch(db);
    batch.set(docRef, {
      ...initial,
      uid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'leaderboard', user.uid), {
      uid: user.uid,
      displayName: initial.displayName,
      sk: initial.sk,
      hat: initial.hat,
      xp: initial.xp,
      wins: initial.st.win,
      goals: initial.st.goal,
      kills: initial.st.kill,
      isPublic: true,
      updatedAt: serverTimestamp(),
    });
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    persistLocalSave(initial);
    return initial;
  }

  const cloudRaw = snap.data() as Partial<PlayerSaveData>;
  const cloudClean = sanitizeSaveData(cloudRaw, fallbackName);
  const merged = mergeCloudAndLocalSave(cloudClean, localData);
  const changed =
    merged.coins !== cloudClean.coins ||
    merged.gems !== cloudClean.gems ||
    merged.xp !== cloudClean.xp ||
    merged.own.length !== cloudClean.own.length;

  if (changed) {
    await saveCloudProfile(user.uid, merged);
  } else {
    persistLocalSave(cloudClean);
  }
  return changed ? merged : cloudClean;
}

export async function saveCloudProfile(uid: string, data: PlayerSaveData): Promise<void> {
  const clean = sanitizeSaveData(data, data.displayName);
  persistLocalSave(clean);

  const playerPath = `players/${uid}`;
  const playerRef = doc(db, 'players', uid);
  const lbRef = doc(db, 'leaderboard', uid);

  try {
    await updateDoc(playerRef, {
      displayName: clean.displayName,
      coins: clean.coins,
      gems: clean.gems,
      xp: clean.xp,
      sk: clean.sk,
      hat: clean.hat,
      tr: clean.tr,
      kt: clean.kt,
      wp: clean.wp,
      own: clean.own,
      snd: clean.snd,
      gq: clean.gq,
      sens: clean.sens,
      df: clean.df,
      st: clean.st,
      ac: clean.ac,
      ch: clean.ch,
      lg: clean.lg,
      soccerStreak: clean.soccerStreak ?? 0,
      soccerArena: clean.soccerArena ?? 'classic',
      controllerCfg: clean.controllerCfg,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, playerPath);
  }

  try {
    await setDoc(
      lbRef,
      {
        uid,
        displayName: clean.displayName,
        sk: clean.sk,
        hat: clean.hat,
        xp: clean.xp,
        wins: clean.st.win,
        goals: clean.st.goal,
        kills: clean.st.kill,
        isPublic: true,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `leaderboard/${uid}`);
  }
}

export async function fetchLeaderboard(maxRows = 12): Promise<LeaderboardRow[]> {
  if (!auth.currentUser) return [];
  const path = 'leaderboard';
  try {
    const q = query(
      collection(db, path),
      where('isPublic', '==', true),
      orderBy('xp', 'desc'),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const val = d.data();
      return {
        uid: String(val.uid || d.id),
        displayName: String(val.displayName || 'لاعب'),
        sk: Number(val.sk || 0),
        hat: Number(val.hat || 0),
        xp: Number(val.xp || 0),
        wins: Number(val.wins || 0),
        goals: Number(val.goals || 0),
        kills: Number(val.kills || 0),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

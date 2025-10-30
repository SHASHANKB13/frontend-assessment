import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Sector, Legend
} from 'recharts';
import { Settings, User, TrendingUp, Zap, ChevronRight, AlertTriangle } from 'lucide-react';
import {
    initializeApp, FirebaseApp
} from 'firebase/app';
import {
    getAuth, Auth, signInAnonymously, signInWithCustomToken, onAuthStateChanged, User as FirebaseUser
} from 'firebase/auth';
import {
    getFirestore, Firestore, doc, getDoc, setDoc, onSnapshot, collection, query, where, addDoc, getDocs, setLogLevel
} from 'firebase/firestore';


// INTERFACES ---

interface CallDatum {
  name: string;
  duration_minutes: number;
}

interface SadPathDatum {
  name: string;
  value: number;
  color: string;
}

interface UserSettings {
    email: string;
    customSadPathData: SadPathDatum[];
    timestamp: string;
}

// Global variables from the execution environment
declare const __app_id: string;
declare const __firebase_config: string;
declare const __initial_auth_token: string | undefined;

//  FIREBASE / FIRESTORE INITIALIZATION AND HOOKS ---

function useFirestore() {
    const [db, setDb] = useState<Firestore | null>(null);
    const [auth, setAuth] = useState<Auth | null>(null);
    const [userId, setUserId] = useState<string | null>(null);
    const [isAuthReady, setIsAuthReady] = useState(false);

    useEffect(() => {
        setLogLevel('Debug');
        try {
            const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
            const firebaseConfig = JSON.parse(__firebase_config);
            const app: FirebaseApp = initializeApp(firebaseConfig);
            const firestoreInstance = getFirestore(app);
            const authInstance = getAuth(app);

            setDb(firestoreInstance);
            setAuth(authInstance);

            const unsubscribe = onAuthStateChanged(authInstance, async (user: FirebaseUser | null) => {
                if (user) {
                    setUserId(user.uid);
                } else {
                    if (typeof __initial_auth_token !== 'undefined') {
                        try {
                            await signInWithCustomToken(authInstance, __initial_auth_token);
                        } catch (error) {
                            console.error("Error signing in with custom token:", error);
                            await signInAnonymously(authInstance);
                        }
                    } else {
                        await signInAnonymously(authInstance);
                    }
                }
                setIsAuthReady(true);
            });

            return () => unsubscribe();
        } catch (e) {
            console.error("Firebase Initialization Failed:", e);
        }
    }, []);

    const userSettingsRef = useCallback((userEmail: string) => {
        if (!db || !userId) return null;
        // Path: /artifacts/{appId}/users/{userId}/callAnalyticsSettings
        const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
        const collectionPath = `/artifacts/${appId}/users/${userId}/callAnalyticsSettings`;
    
        return doc(db, collectionPath, 'settings'); 

    }, [db, userId]);

    return { db, auth, userId, isAuthReady, userSettingsRef };
}


//  DUMMY DATA ---

const DUMMY_CALL_DURATION_DATA: CallDatum[] = [
    { name: '1am', duration_minutes: 400 },
    { name: '4am', duration_minutes: 300 },
    { name: '7am', duration_minutes: 500 },
    { name: '10am', duration_minutes: 700 },
    { name: '1pm', duration_minutes: 650 },
    { name: '4pm', duration_minutes: 900 },
    { name: '7pm', duration_minutes: 750 },
    { name: '10pm', duration_minutes: 450 },
];

const INITIAL_SAD_PATH_DATA: SadPathDatum[] = [
    { name: "Verbal Aggression", value: 15, color: "#92e3a9" },
    { name: "Customer Hostility", value: 25, color: "#61a0f8" },
    { name: "Assistant did not speak French", value: 35, color: "#3777d3" },
    { name: "Unsupported Language", value: 45, color: "#1e52a9" },
    { name: "Assistant did not speak Spanish", value: 55, color: "#0d2b59" },
    { name: "Incorrect caller identity", value: 65, color: "#000000" },
    { name: "Caller Identification", value: 75, color: "#c0c0c0" },
    { name: "User refused to confirm identity", value: 85, color: "#e0e0e0" },
];


// -- CHART COMPONENTS ---

const Card: React.FC<{ title: string; icon: React.ReactNode; children: React.ReactNode; className?: string }> = ({ title, icon, children, className = '' }) => (
    <div className={`bg-white p-6 rounded-xl shadow-lg transition-shadow hover:shadow-xl ${className}`}>
        <div className="flex items-center mb-4 text-gray-700">
            {icon}
            <h2 className="text-xl font-semibold ml-2">{title}</h2>
        </div>
        {children}
    </div>
);

// Customized Line Chart to look like the wave in the image (Call Duration Analysis)
const CallDurationChart: React.FC = () => (
    <Card title="Call Duration Analysis" icon={<TrendingUp className="w-5 h-5 text-indigo-500" />}>
        <ResponsiveContainer width="100%" height={200}>
            <LineChart
                data={DUMMY_CALL_DURATION_DATA}
                margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
            >
                <defs>
                    {/* Define a gradient for the area fill to match the image theme */}
                    <linearGradient id="colorWave" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.8} />
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                    </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e0e0e0" />
                <XAxis dataKey="name" stroke="#6b7280" />
                <YAxis stroke="#6b7280" />
                <Tooltip
                    contentStyle={{ backgroundColor: 'rgba(255, 255, 255, 0.9)', border: '1px solid #ccc', borderRadius: '8px' }}
                    labelStyle={{ fontWeight: 'bold' }}
                    formatter={(value: number, name: string) => [`${value} min`, name]}
                />
                <Line
                    type="monotone"
                    dataKey="duration_minutes"
                    stroke="#3b82f6"
                    strokeWidth={3}
                    dot={false}
                    fill="url(#colorWave)"
                />
            </LineChart>
        </ResponsiveContainer>
    </Card>
);

// Customized Sunburst/Radial Chart 
const SadPathChart: React.FC<{ data: SadPathDatum[] }> = ({ data }) => {
    const total = data.reduce((sum, d) => sum + d.value, 0);

    const renderCustomizedLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent, index }: any) => {
        const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
        const x = cx + radius * Math.cos(-midAngle * Math.PI / 180);
        const y = cy + radius * Math.sin(-midAngle * Math.PI / 180);
        const datum = data[index];
        
        return (
            <text x={x} y={y} fill="white" textAnchor={x > cx ? 'start' : 'end'} dominantBaseline="central" className="text-xs font-medium">
                {`${datum.name} (${(percent * 100).toFixed(0)}%)`}
            </text>
        );
    };

    return (
        <Card title="Sad Path Analysis" icon={<Zap className="w-5 h-5 text-red-500" />}>
            <div className="flex flex-col items-center justify-center">
                <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                        <Pie
                            data={data}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={140}
                            fill="#8884d8"
                            paddingAngle={2}
                            // label={renderCustomizedLabel} // Disabling custom label to use Legend
                            labelLine={false}
                        >
                            {data.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} stroke={entry.color} />
                            ))}
                        </Pie>
                        <Tooltip
                            formatter={(value: number, name: string, props: any) => [`${value} (Total: ${total})`, props.payload.name]}
                        />
                        <Legend wrapperStyle={{fontSize: '12px'}} />
                    </PieChart>
                </ResponsiveContainer>
                <p className="text-sm text-gray-500 mt-2">Total Sad Path Instances: {total}</p>
            </div>
        </Card>
    );
};


// --- SETTINGS MODAL ---

interface SettingsModalProps {
    onClose: () => void;
    currentData: SadPathDatum[];
    onSave: (email: string, newData: SadPathDatum[]) => void;
    previousSettings: UserSettings | null;
}

const SettingsModal: React.FC<SettingsModalProps> = ({ onClose, currentData, onSave, previousSettings }) => {
    const [email, setEmail] = useState('');
    const [tempData, setTempData] = useState<SadPathDatum[]>(currentData);
    const [confirmOverwrite, setConfirmOverwrite] = useState(false);

    // Load previous data if it exists and we're in overwrite confirmation mode
    const dataToEdit = previousSettings && confirmOverwrite ? previousSettings.customSadPathData : tempData;

    const handleValueChange = (index: number, value: string) => {
        const newValue = parseFloat(value);
        if (!isNaN(newValue) && newValue >= 0) {
            setTempData(prev => prev.map((item, i) =>
                i === index ? { ...item, value: newValue } : item
            ));
        }
    };

    const handleNext = () => {
        if (!email || !email.includes('@')) {
            alert("Please enter a valid email address."); 
            return;
        }

        if (previousSettings && previousSettings.email === email) {
            setConfirmOverwrite(true);
        } else {
            handleSaveData();
        }
    };

    const handleSaveData = () => {
        onSave(email, tempData);
        onClose();
    };

    const previousDataSummary = previousSettings?.customSadPathData.map(d => `${d.name}: ${d.value}`).join(', ');

    return (
        <div className="fixed inset-0 bg-gray-900 bg-opacity-75 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg transition-all transform scale-100 p-6">
                <h3 className="text-2xl font-bold text-gray-800 border-b pb-3 mb-4 flex items-center">
                    <Settings className="w-6 h-6 mr-2 text-indigo-500" />
                    Customize Analytics Data
                </h3>

                {!confirmOverwrite ? (
                    <>
                        <p className="mb-4 text-gray-600">Enter your email to load/save your custom settings. New values will be saved against this email.</p>
                        <div className="mb-6">
                            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                            <input
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500"
                                placeholder="name@example.com"
                            />
                        </div>

                        <h4 className="text-lg font-semibold mb-3">Edit Sad Path Values</h4>
                        <div className="space-y-3 max-h-64 overflow-y-auto pr-2">
                            {tempData.map((item, index) => (
                                <div key={item.name} className="flex items-center justify-between">
                                    <label className="text-gray-700">{item.name}</label>
                                    <input
                                        type="number"
                                        min="0"
                                        value={item.value}
                                        onChange={(e) => handleValueChange(index, e.target.value)}
                                        className="w-24 p-2 border border-gray-300 rounded-lg text-right"
                                    />
                                </div>
                            ))}
                        </div>

                        <div className="mt-6 flex justify-end space-x-3">
                            <button
                                onClick={onClose}
                                className="px-4 py-2 text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleNext}
                                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition flex items-center"
                            >
                                Next <ChevronRight className="w-4 h-4 ml-1" />
                            </button>
                        </div>
                    </>
                ) : (
                    // Overwrite Confirmation View
                    <div className="p-4 bg-yellow-50 border-l-4 border-yellow-400 rounded-lg">
                        <div className="flex items-center mb-4">
                            <AlertTriangle className="w-6 h-6 text-yellow-500 mr-2" />
                            <h4 className="text-xl font-semibold text-yellow-800">Overwrite Confirmation</h4>
                        </div>
                        <p className="text-gray-700 mb-3">
                            Settings for **{email}** already exist (saved on {previousSettings?.timestamp}).
                        </p>
                        <div className="text-sm p-3 bg-white rounded-md shadow-inner mb-4">
                            <p className="font-semibold mb-1 text-gray-700">Previous Values:</p>
                            <p className="text-gray-600 truncate">{previousDataSummary}</p>
                        </div>
                        <p className="font-medium text-gray-800 mb-4">
                            Do you want to overwrite your previous settings with the new data?
                        </p>

                        <div className="flex justify-end space-x-3">
                            <button
                                onClick={() => setConfirmOverwrite(false)}
                                className="px-4 py-2 text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition"
                            >
                                Cancel / Go Back
                            </button>
                            <button
                                onClick={handleSaveData}
                                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition"
                            >
                                Overwrite
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};


// --- MAIN APPLICATION COMPONENT ---

const App: React.FC = () => {
    const { db, userId, isAuthReady, userSettingsRef } = useFirestore();

    const [showSettingsModal, setShowSettingsModal] = useState(false);
    const [sadPathData, setSadPathData] = useState<SadPathDatum[]>(INITIAL_SAD_PATH_DATA);
    const [previousSettings, setPreviousSettings] = useState<UserSettings | null>(null);
    const [currentEmail, setCurrentEmail] = useState<string | null>(null);

    // Load user settings when authenticated
    useEffect(() => {
        if (!isAuthReady || !db || !userId) return;

        // specific to the authenticated user ID in this environment.
        const settingsDocRef = doc(db, `/artifacts/${__app_id}/users/${userId}/callAnalyticsSettings`, 'settings');

        const unsubscribe = onSnapshot(settingsDocRef, (docSnap) => {
            if (docSnap.exists()) {
                const loadedSettings = docSnap.data() as UserSettings;
                setPreviousSettings(loadedSettings);
                setCurrentEmail(loadedSettings.email);
                setSadPathData(loadedSettings.customSadPathData);
                console.log("Successfully loaded custom settings.");
            } else {
                setPreviousSettings(null);
                setCurrentEmail(null);
                setSadPathData(INITIAL_SAD_PATH_DATA); // Reset to dummy data if no settings
            }
        }, (error) => {
            console.error("Error listening to settings:", error);
        });

        return () => unsubscribe();
    }, [isAuthReady, db, userId]);


    const handleSaveSettings = async (email: string, newData: SadPathDatum[]) => {
        if (!db || !userId) {
            console.error("Database or User ID not available for saving.");
            return;
        }

        const settingsToSave: UserSettings = {
            email: email,
            customSadPathData: newData,
            timestamp: new Date().toISOString(),
        };

        try {
            const settingsDocRef = doc(db, `/artifacts/${__app_id}/users/${userId}/callAnalyticsSettings`, 'settings');
            await setDoc(settingsDocRef, settingsToSave);
            setSadPathData(newData); // Update the chart immediately
            setCurrentEmail(email);
            console.log(`Settings saved successfully for ${email}.`);
        } catch (error) {
            console.error("Failed to save settings to Firestore:", error);
        }
    };

    return (
        <div className="min-h-screen bg-gray-50 font-sans p-4 md:p-8">
            <header className="flex justify-between items-center mb-8 pb-4 border-b border-gray-200">
                <h1 className="text-3xl font-extrabold text-gray-900 flex items-center">
                    <User className="w-7 h-7 mr-3 text-indigo-600" />
                    Voice Agent Analytics
                </h1>
                <div className="flex items-center space-x-4">
                    {currentEmail && (
                         <div className="text-sm text-gray-600 bg-indigo-100 px-3 py-1 rounded-full shadow-sm">
                            Settings loaded for: <span className="font-semibold">{currentEmail}</span>
                        </div>
                    )}
                    <button
                        onClick={() => setShowSettingsModal(true)}
                        className="p-3 bg-indigo-600 text-white rounded-full shadow-md hover:bg-indigo-700 transition duration-300 flex items-center"
                        aria-label="Open Settings"
                        disabled={!isAuthReady}
                    >
                        <Settings className="w-5 h-5" />
                    </button>
                </div>
            </header>

            {!isAuthReady && (
                <div className="text-center p-8 bg-yellow-100 rounded-xl text-yellow-800">
                    Loading authentication state...
                </div>
            )}

            <main className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                <CallDurationChart />
                <SadPathChart data={sadPathData} />

                {/* Additional Dummy Card for UI balance */}
                <Card title="Agent Scorecard" icon={<TrendingUp className="w-5 h-5 text-green-500" />} className="lg:col-span-2">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
                        <div className="bg-green-50 p-4 rounded-lg">
                            <p className="text-3xl font-bold text-green-700">92.5%</p>
                            <p className="text-sm text-gray-500">Resolution Rate</p>
                        </div>
                        <div className="bg-blue-50 p-4 rounded-lg">
                            <p className="text-3xl font-bold text-blue-700">4:35 min</p>
                            <p className="text-sm text-gray-500">Avg. Handle Time</p>
                        </div>
                        <div className="bg-red-50 p-4 rounded-lg">
                            <p className="text-3xl font-bold text-red-700">0.8%</p>
                            <p className="text-sm text-gray-500">Escalation Rate</p>
                        </div>
                        <div className="bg-yellow-50 p-4 rounded-lg">
                            <p className="text-3xl font-bold text-yellow-700">8.1</p>
                            <p className="text-sm text-gray-500">CSAT Score</p>
                        </div>
                    </div>
                </Card>
            </main>

            {showSettingsModal && (
                <SettingsModal
                    onClose={() => setShowSettingsModal(false)}
                    currentData={sadPathData}
                    onSave={handleSaveSettings}
                    previousSettings={previousSettings}
                />
            )}
        </div>
    );
};

export default App;

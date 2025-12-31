import React, { useState, useEffect } from 'react';
import { TripData, TabView, Expense, DayPlan } from './types';
import ItineraryView from './components/ItineraryView';
import ExpenseView from './components/ExpenseView';
import TranslateView from './components/TranslateView';
import { CalendarDays, DollarSign, Languages, Plane, Plus, MapPin, ArrowRight, Loader2, Coins, Menu, Trash2, X } from 'lucide-react';
import { calculateTripDuration } from './utils/travelLibrary';
import { getDestinationCurrency } from './services/geminiService';

// Initial Empty Data State Template
const createNewTrip = (): TripData => ({
  id: Date.now().toString(),
  destination: "",
  startDate: new Date().toISOString().split('T')[0],
  endDate: new Date().toISOString().split('T')[0],
  currency: "TWD",
  exchangeRate: 1,
  companions: ["我"],
  itinerary: [],
  expenses: []
});

const App: React.FC = () => {
  // State for Trips
  const [trips, setTrips] = useState<TripData[]>([]);
  const [currentTripId, setCurrentTripId] = useState<string | null>(null);

  // UI State
  const [activeTab, setActiveTab] = useState<TabView>(TabView.ITINERARY);
  const [activeDay, setActiveDay] = useState<number>(1);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  // Form State (Create/Edit Trip)
  const [destinationInput, setDestinationInput] = useState("");
  const [startDateInput, setStartDateInput] = useState(new Date().toISOString().split('T')[0]);
  const [endDateInput, setEndDateInput] = useState(new Date().toISOString().split('T')[0]);
  // Removed daysInput state, calculated derived from dates instead
  
  // Currency State
  const [currencyCode, setCurrencyCode] = useState("TWD");
  const [exchangeRate, setExchangeRate] = useState(1);
  const [isDetectingCurrency, setIsDetectingCurrency] = useState(false);

  // --- Persistence Logic ---
  useEffect(() => {
    const savedTrips = localStorage.getItem('travelGenie_trips');
    if (savedTrips) {
      try {
        const parsed = JSON.parse(savedTrips);
        if (parsed.length > 0) {
            setTrips(parsed);
            setCurrentTripId(parsed[0].id);
        } else {
            setShowCreateModal(true);
        }
      } catch (e) {
        console.error("Failed to load trips", e);
        setShowCreateModal(true);
      }
    } else {
      setShowCreateModal(true);
    }
  }, []);

  useEffect(() => {
    if (trips.length > 0) {
        localStorage.setItem('travelGenie_trips', JSON.stringify(trips));
    }
  }, [trips]);

  // --- Computed Current Trip ---
  const currentTrip = trips.find(t => t.id === currentTripId) || null;

  // --- Handlers ---

  // Auto-detect currency
  useEffect(() => {
      const timer = setTimeout(async () => {
          if (destinationInput && destinationInput.length > 1 && showCreateModal) {
              setIsDetectingCurrency(true);
              const result = await getDestinationCurrency(destinationInput);
              if (result && result.currencyCode) {
                  setCurrencyCode(result.currencyCode);
                  setExchangeRate(result.rateToTWD);
              }
              setIsDetectingCurrency(false);
          }
      }, 1000); 
      return () => clearTimeout(timer);
  }, [destinationInput, showCreateModal]);

  // Handle Date Logic
  const handleStartDateChange = (date: string) => {
      setStartDateInput(date);
      // Automatically push end date if it becomes earlier than start date
      if (endDateInput && date > endDateInput) {
          setEndDateInput(date);
      }
  };

  const handleEndDateChange = (date: string) => {
      setEndDateInput(date);
  };

  const handleCreateTrip = () => {
      if (!destinationInput || !startDateInput || !endDateInput) {
          alert("請填寫完整資訊");
          return;
      }

      const daysCount = calculateTripDuration(startDateInput, endDateInput);

      if (daysCount < 1) {
          alert("結束日期必須晚於或等於開始日期");
          return;
      }

      const newItinerary: DayPlan[] = [];
      const start = new Date(startDateInput);

      for (let i = 0; i < daysCount; i++) {
          const currentDate = new Date(start);
          currentDate.setDate(start.getDate() + i);
          const dateStr = `${currentDate.getMonth() + 1}/${currentDate.getDate()}`; 
          
          newItinerary.push({
              day: i + 1,
              date: dateStr,
              activities: [],
              accommodationOptions: [],
              location: destinationInput // Default location
          });
      }

      const newTrip: TripData = {
          ...createNewTrip(),
          id: Date.now().toString(),
          destination: destinationInput,
          startDate: startDateInput,
          endDate: endDateInput,
          currency: currencyCode,
          exchangeRate: exchangeRate,
          itinerary: newItinerary
      };

      setTrips(prev => [...prev, newTrip]);
      setCurrentTripId(newTrip.id);
      setActiveDay(1);
      setShowCreateModal(false);
      setIsMenuOpen(false); // Close menu if open
      
      // Reset form
      setDestinationInput("");
      const today = new Date().toISOString().split('T')[0];
      setStartDateInput(today);
      setEndDateInput(today);
  };

  const handleDeleteTrip = (e: React.MouseEvent, id: string) => {
      e.stopPropagation();
      if(window.confirm("確定要刪除此旅程嗎？")) {
          const newTrips = trips.filter(t => t.id !== id);
          setTrips(newTrips);
          if (newTrips.length > 0) {
              setCurrentTripId(newTrips[0].id);
          } else {
              setCurrentTripId(null);
              setShowCreateModal(true);
          }
      }
  }

  // Generic Updater for Current Trip
  const updateCurrentTrip = (newData: Partial<TripData>) => {
      setTrips(prev => prev.map(t => t.id === currentTripId ? { ...t, ...newData } : t));
  };

  // Expense Handlers
  const handleAddExpense = (expense: Expense) => {
      if (!currentTrip) return;
      updateCurrentTrip({ expenses: [...currentTrip.expenses, expense] });
  };

  const handleRemoveExpense = (id: string) => {
      if (!currentTrip) return;
      updateCurrentTrip({ expenses: currentTrip.expenses.filter(e => e.id !== id) });
  };

  const handleUpdateCompanions = (newCompanions: string[], renames: Record<string, string>) => {
      if (!currentTrip) return;
      
      let updatedExpenses = [...currentTrip.expenses];
      if (Object.keys(renames).length > 0) {
          updatedExpenses = updatedExpenses.map(expense => {
              if (renames[expense.payer]) {
                  return { ...expense, payer: renames[expense.payer] };
              }
              return expense;
          });
      }

      updateCurrentTrip({
          companions: newCompanions,
          expenses: updatedExpenses
      });
  };

  // Helper to set default dates when opening create modal
  const openCreateModal = () => {
    setDestinationInput(""); 
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    const nextWeek = new Date(today);
    nextWeek.setDate(today.getDate() + 4); // Default 5 days
    const nextWeekStr = nextWeek.toISOString().split('T')[0];

    setStartDateInput(todayStr);
    setEndDateInput(nextWeekStr);
    setShowCreateModal(true); 
    setIsMenuOpen(false); 
  };


  return (
    <div className="h-screen w-full bg-white flex flex-col font-sans overflow-hidden">
      
      {/* Sidebar Overlay */}
      {isMenuOpen && (
          <div className="fixed inset-0 z-50 flex">
              <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setIsMenuOpen(false)}></div>
              <div className="bg-white w-4/5 max-w-xs h-full relative z-10 shadow-2xl flex flex-col animate-in slide-in-from-left duration-300">
                  <div className="p-6 bg-teal-600 text-white flex justify-between items-center">
                      <h2 className="text-xl font-black">我的旅程</h2>
                      <button onClick={() => setIsMenuOpen(false)}><X className="w-6 h-6"/></button>
                  </div>
                  <div className="flex-1 overflow-y-auto p-4 space-y-3">
                      {trips.map(trip => (
                          <div 
                            key={trip.id} 
                            onClick={() => { setCurrentTripId(trip.id); setIsMenuOpen(false); }}
                            className={`p-4 rounded-xl border flex justify-between items-center cursor-pointer transition ${currentTripId === trip.id ? 'border-teal-500 bg-teal-50 ring-1 ring-teal-500' : 'border-gray-200 hover:bg-gray-50'}`}
                          >
                              <div>
                                  <h3 className="font-bold text-gray-800">{trip.destination}</h3>
                                  <p className="text-xs text-gray-500">{trip.startDate} ({calculateTripDuration(trip.startDate, trip.endDate)}天)</p>
                              </div>
                              <button onClick={(e) => handleDeleteTrip(e, trip.id)} className="text-gray-300 hover:text-red-500 p-2">
                                  <Trash2 className="w-4 h-4"/>
                              </button>
                          </div>
                      ))}
                  </div>
                  <div className="p-4 border-t border-gray-100">
                      <button 
                        onClick={openCreateModal}
                        className="w-full bg-teal-600 text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2 hover:bg-teal-700 transition"
                      >
                          <Plus className="w-5 h-5"/> 建立新旅程
                      </button>
                  </div>
              </div>
          </div>
      )}

      {/* Header */}
      <div className="bg-teal-600 pt-8 pb-4 px-6 shadow-lg z-10 shrink-0">
        <div className="flex justify-between items-start mb-4">
            <button onClick={() => setIsMenuOpen(true)} className="p-2 -ml-2 text-teal-100 hover:text-white transition">
                <Menu className="w-7 h-7" />
            </button>
            <div className="text-right">
                 {currentTrip ? (
                     <>
                        <h1 className="text-2xl font-black text-white leading-tight tracking-tight text-right">
                            {currentTrip.destination}
                        </h1>
                        <p className="text-teal-200 text-xs font-bold tracking-wide uppercase mt-1">
                            {currentTrip.startDate} • {calculateTripDuration(currentTrip.startDate, currentTrip.endDate)} DAYS
                        </p>
                     </>
                 ) : (
                     <h1 className="text-2xl font-black text-white">TravelGenie</h1>
                 )}
            </div>
        </div>

        {/* Day Selector (Only show if itinerary exists and active tab is Itinerary) */}
        {currentTrip && currentTrip.itinerary.length > 0 && activeTab === TabView.ITINERARY && (
          <div className="flex space-x-3 overflow-x-auto hide-scrollbar pb-2 pt-2 -mx-2 px-2">
            {currentTrip.itinerary.map((day) => (
              <button
                key={day.day}
                onClick={() => setActiveDay(day.day)}
                className={`flex-shrink-0 flex flex-col items-center justify-center w-14 h-16 py-1 rounded-2xl transition-all duration-300 transform ${
                  activeDay === day.day
                    ? 'bg-white text-teal-700 shadow-lg scale-105'
                    : 'bg-teal-700/50 text-teal-100 hover:bg-teal-700'
                }`}
              >
                <span className="text-[10px] font-bold opacity-80">{day.date}</span>
                <span className="text-lg font-black">D{day.day}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto bg-gray-50 relative">
        {!currentTrip ? (
            <div className="flex flex-col items-center justify-center h-full p-8 text-center text-gray-400">
                <Plane className="w-16 h-16 mb-4 text-gray-300"/>
                <p>請建立新的旅程</p>
                <button onClick={openCreateModal} className="mt-4 text-teal-600 font-bold underline">建立旅程</button>
            </div>
        ) : (
            <>
                {activeTab === TabView.ITINERARY && (
                    <ItineraryView 
                        tripData={currentTrip} 
                        activeDay={activeDay} 
                        onTripUpdate={(newData) => updateCurrentTrip(newData)} 
                    />
                )}
                {activeTab === TabView.EXPENSES && (
                    <ExpenseView 
                        expenses={currentTrip.expenses} 
                        companions={currentTrip.companions}
                        onAddExpense={handleAddExpense} 
                        onRemoveExpense={handleRemoveExpense}
                        onUpdateCompanions={handleUpdateCompanions}
                        currencyCode={currentTrip.currency}
                        exchangeRate={currentTrip.exchangeRate}
                    />
                )}
                {activeTab === TabView.TRANSLATE && <TranslateView />}
            </>
        )}
      </div>

      {/* Bottom Navigation */}
      <div className="bg-white border-t border-gray-100 pb-safe px-6 py-2 shrink-0 z-20">
        <div className="flex justify-between items-center max-w-xs mx-auto">
          <NavButton 
            active={activeTab === TabView.TRANSLATE} 
            onClick={() => setActiveTab(TabView.TRANSLATE)} 
            icon={<Languages className="w-6 h-6" />} 
            label="翻譯" 
          />
           <NavButton 
            active={activeTab === TabView.ITINERARY} 
            onClick={() => setActiveTab(TabView.ITINERARY)} 
            icon={<CalendarDays className="w-6 h-6" />} 
            label="行程" 
          />
          <NavButton 
            active={activeTab === TabView.EXPENSES} 
            onClick={() => setActiveTab(TabView.EXPENSES)} 
            icon={<DollarSign className="w-6 h-6" />} 
            label="分帳" 
          />
        </div>
      </div>

      {/* Create Trip Modal */}
      {showCreateModal && (
          <div className="fixed inset-0 bg-teal-900/90 z-50 flex items-center justify-center p-6">
              <div className="bg-white w-full max-w-sm rounded-3xl p-8 shadow-2xl relative">
                  {trips.length > 0 && (
                      <button onClick={() => setShowCreateModal(false)} className="absolute top-4 right-4 p-2 text-gray-400 hover:text-gray-600">
                          <X className="w-6 h-6"/>
                      </button>
                  )}
                  <div className="flex justify-center mb-6">
                      <div className="bg-teal-100 p-4 rounded-full">
                        <Plane className="w-8 h-8 text-teal-600"/> 
                      </div>
                  </div>
                  <h2 className="text-2xl font-black text-gray-900 text-center mb-1">
                      建立新旅程
                  </h2>
                  <p className="text-gray-400 text-sm text-center mb-6">簡單幾步，開始規劃您的冒險！</p>
                  
                  <div className="space-y-5">
                      <div>
                          <label className="text-xs font-bold text-gray-400 uppercase ml-1">目的地 (英文/中文)</label>
                          <div className="relative">
                              <input 
                                  className="w-full px-4 py-3 bg-gray-50 rounded-xl font-bold text-gray-800 outline-none focus:ring-2 focus:ring-teal-500 border border-gray-200"
                                  placeholder="例如：Tokyo, Osaka"
                                  value={destinationInput}
                                  onChange={e => setDestinationInput(e.target.value)}
                              />
                               <div className="absolute right-4 top-3.5 text-gray-400">
                                   {isDetectingCurrency ? <Loader2 className="w-5 h-5 animate-spin text-teal-500"/> : <MapPin className="w-5 h-5"/>}
                               </div>
                          </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                          <div>
                              <label className="text-xs font-bold text-gray-400 uppercase ml-1">開始日期</label>
                              <input 
                                  type="date"
                                  className="w-full py-3 px-3 bg-gray-50 rounded-xl font-bold text-gray-800 outline-none focus:ring-2 focus:ring-teal-500 border border-gray-200"
                                  value={startDateInput}
                                  onChange={e => handleStartDateChange(e.target.value)}
                              />
                          </div>
                          <div>
                              <label className="text-xs font-bold text-gray-400 uppercase ml-1">結束日期</label>
                              <input 
                                  type="date"
                                  className="w-full py-3 px-3 bg-gray-50 rounded-xl font-bold text-gray-800 outline-none focus:ring-2 focus:ring-teal-500 border border-gray-200"
                                  value={endDateInput}
                                  min={startDateInput}
                                  onChange={e => handleEndDateChange(e.target.value)}
                              />
                          </div>
                      </div>

                      <div className="text-center">
                          <span className="bg-gray-100 text-gray-500 px-3 py-1 rounded-full text-xs font-bold">
                              共 {calculateTripDuration(startDateInput, endDateInput)} 天
                          </span>
                      </div>

                      {/* Currency & Exchange Rate */}
                      <div>
                          <label className="text-xs font-bold text-gray-400 uppercase ml-1 flex justify-between">
                              <span>匯率 ({currencyCode}:台幣)</span>
                              <span className="text-xs text-teal-600 font-normal">{isDetectingCurrency ? '偵測中...' : '可手動修改'}</span>
                          </label>
                          <div className="relative">
                              <input 
                                  type="number"
                                  step="0.001"
                                  className="w-full px-4 py-3 bg-gray-50 rounded-xl font-bold text-gray-800 outline-none focus:ring-2 focus:ring-teal-500 border border-gray-200 text-right"
                                  value={exchangeRate}
                                  onChange={e => setExchangeRate(parseFloat(e.target.value))}
                              />
                              <div className="absolute left-4 top-3.5 text-gray-400 pointer-events-none flex items-center gap-1">
                                  <Coins className="w-5 h-5" />
                              </div>
                          </div>
                      </div>

                      <button 
                          onClick={handleCreateTrip}
                          className="w-full bg-teal-600 text-white font-bold py-4 rounded-xl shadow-lg hover:bg-teal-700 active:scale-95 transition-all flex items-center justify-center gap-2 mt-2"
                      >
                          開始規劃 <ArrowRight className="w-5 h-5"/>
                      </button>
                  </div>
              </div>
          </div>
      )}

    </div>
  );
};

const NavButton: React.FC<{ active: boolean; onClick: () => void; icon: React.ReactNode; label: string }> = ({ active, onClick, icon, label }) => (
  <button 
    onClick={onClick}
    className={`flex flex-col items-center justify-center w-16 h-16 rounded-2xl transition-all duration-300 ${
      active ? 'text-teal-600 bg-teal-50 translate-y-[-8px]' : 'text-gray-400 hover:text-gray-600'
    }`}
  >
    {icon}
    {active && <span className="text-[10px] font-bold mt-1">{label}</span>}
  </button>
);

export default App;
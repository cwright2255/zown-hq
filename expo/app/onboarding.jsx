import React, { useState, useEffect, useMemo, useRef } from 'react';
import { DIET_OPTIONS, ALLERGY_OPTIONS, AVOID_OPTIONS } from '@/lib/dietProfile';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  Animated,
  Dimensions
} from 'react-native';
import { useRouter } from 'expo-router';
import { useUserStore } from '@/store/userStore';
import { logOnboardingCompleted } from '@/src/services/analytics';
import { ChevronLeft } from 'lucide-react-native';
import { httpsCallable } from 'firebase/functions';
import { auth, functions } from '../src/config/firebase';
import { checkDateOfBirth, dateOfBirthMessage } from '@/lib/ageGate';
import { removeUnderageAccount, UNDERAGE_TITLE, UNDERAGE_MESSAGES } from '@/services/underageRemoval';
import { logOut } from '@/lib/logOut';
import ZownLogo from '@/components/ZownLogo';

const { width } = Dimensions.get('window');

// Option Lists
const GOALS = [
  { id: 'lose_weight', label: 'Lose Weight', icon: '⚖️' },
  { id: 'build_muscle', label: 'Build Muscle', icon: '💪' },
  { id: 'improve_endurance', label: 'Improve Endurance', icon: '❤️' },
  { id: 'stay_active', label: 'Stay Active', icon: '🏃' },
  { id: 'train_for_race', label: 'Train for a Race', icon: '⏱️' },
  { id: 'eat_healthier', label: 'Eat Healthier', icon: '🍎' },
  { id: 'reduce_stress', label: 'Reduce Stress', icon: '🧠' }
];

const ACTIVITY_LEVELS = [
  { id: 'sedentary', label: 'Sedentary', desc: 'Little to no exercise, desk job' },
  { id: 'lightly_active', label: 'Lightly Active', desc: 'Light exercise or sports 1-3 days/week' },
  { id: 'moderately_active', label: 'Moderately Active', desc: 'Moderate exercise or sports 3-5 days/week' },
  { id: 'very_active', label: 'Very Active', desc: 'Hard exercise or sports 6-7 days/week' },
  { id: 'extremely_active', label: 'Extremely Active', desc: 'Very hard exercise, physical job or athlete' }
];

// Shared with Edit Profile, Recipes and the AI coach (lib/dietProfile.js).
const NUTRITION_PREFERENCES = DIET_OPTIONS;

export default function OnboardingScreen() {
  const router = useRouter();
  const { user, completeOnboarding, saveProfile, loadProfile } = useUserStore();

  // Step indicator
  const [step, setStep] = useState(1);

  // Form Fields State
  const [name, setName] = useState('');
  const [dob, setDob] = useState('');
  const [dobError, setDobError] = useState(null);
  // Set when the date of birth makes the person younger than 13 (lib/ageGate.js): null | 'working' | 'removed' | 'failed'.
  const [underage, setUnderage] = useState(null);
  const [gender, setGender] = useState('Prefer not to say');
  
  // Height / Weight units and values
  const [isMetric, setIsMetric] = useState(true);
  const [heightVal, setHeightVal] = useState(''); // cm or feet portion
  const [heightInches, setHeightInches] = useState(''); // inches portion if imperial
  const [weightVal, setWeightVal] = useState(''); // kg or lbs

  const [activityLevel, setActivityLevel] = useState('moderately_active');
  const [selectedGoals, setSelectedGoals] = useState([]);
  const [nutritionPreference, setNutritionPreference] = useState('no_preference');
  const [foodAllergies, setFoodAllergies] = useState([]);
  const [avoidFoods, setAvoidFoods] = useState([]);
  const toggleInList = (setter, id) =>
    setter((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  
  // Workout preferences
  const [daysPerWeek, setDaysPerWeek] = useState('3');
  const [duration, setDuration] = useState('30min');
  const [timeOfDay, setTimeOfDay] = useState('Morning');

  // Load initial name from user store if present
  useEffect(() => {
    if (user?.name) {
      setName(user.name);
    }
  }, [user]);

  // Handle goals toggling (1-3 goals)
  const toggleGoal = (id) => {
    if (selectedGoals.includes(id)) {
      setSelectedGoals(selectedGoals.filter(g => g !== id));
    } else {
      if (selectedGoals.length < 3) {
        setSelectedGoals([...selectedGoals, id]);
      }
    }
  };

  // Convert height to cm for storage. A blank stays blank (null): the screens that need a height ask for it, instead of working from a
  // number the person never gave. In feet and inches, feet alone is enough (5 ft, no inches, is 5 ft 0 in); inches alone is not a height.
  const getCalculatedHeight = () => {
    if (isMetric) {
      const cm = parseFloat(heightVal);
      return cm > 0 ? cm : null;
    }
    const ft = parseFloat(heightVal);
    if (!(ft > 0)) return null;
    const inch = parseFloat(heightInches) || 0;
    return Math.round((ft * 12 + inch) * 2.54);
  };

  // Convert weight to kg for storage. A blank stays blank (null), as for height.
  const getCalculatedWeight = () => {
    const entered = parseFloat(weightVal);
    if (!(entered > 0)) return null;
    return isMetric ? entered : Math.round(entered * 0.453592);
  };

  // The person is under 13 (lib/ageGate.js): the account they just made is removed and they go no further. The date they typed is not kept.
  // A ref, not the state above: a second tap in the same moment must not start a second removal.
  const removalStarted = useRef(false);
  const handleUnderage = async () => {
    if (removalStarted.current) return;
    removalStarted.current = true;
    setUnderage('working');
    const { removed } = await removeUnderageAccount({
      auth,
      deleteAccount: () => httpsCallable(functions, 'deleteMyAccount', { timeout: 540000 })({}),
      endSession: logOut,
    });
    setDob('');
    setUnderage(removed ? 'removed' : 'failed');
  };

  // Continue on About You: the date of birth must be a real date, and the person must be 13 or older.
  const submitAboutYou = () => {
    const check = checkDateOfBirth(dob);
    if (check.ok) {
      setDobError(null);
      nextStep();
    } else if (check.reason === 'under_age') {
      handleUnderage();
    } else {
      setDobError(dateOfBirthMessage(check.reason));
    }
  };

  // The "onboarding completed" event is sent once, however Finish ends: a second tap, or the fallback below after a save error.
  const finishLogged = useRef(false);
  const logFinished = () => {
    if (finishLogged.current) return;
    finishLogged.current = true;
    logOnboardingCompleted();
  };

  // Save profile and finish
  const handleFinish = async (destination = '/hq') => {
    // The date of birth is checked again here: it is the one answer the rest of the profile is built on.
    const dobCheck = checkDateOfBirth(dob);
    if (!dobCheck.ok) {
      if (dobCheck.reason === 'under_age') {
        handleUnderage();
      } else {
        setDobError(dateOfBirthMessage(dobCheck.reason));
        setStep(2);
      }
      return;
    }

    try {
      const calculatedHeight = getCalculatedHeight();
      const calculatedWeight = getCalculatedWeight();
      const calculatedAge = dobCheck.age;

      // Setup clean, well-structured user object matching Firestore requirements
      const profileData = {
        name: name || 'User',
        dob: dobCheck.iso,
        gender: gender,
        // Real fix, not redundant with fitnessMetrics below: body-scan/capture.jsx
        // pre-fills its own form from these exact top-level field names
        // (user.heightCm, user.weightKg, user.age, user.gender) and skips
        // showing that form entirely once heightCm is present. Without these,
        // completing onboarding wouldn't actually carry height/weight/age
        // into the scan flow - the scan would silently start with those
        // fields empty despite the person having just provided them here.
        heightCm: calculatedHeight,
        weightKg: calculatedWeight,
        age: calculatedAge,
        // When Finish was pressed. The saved profile carries it, so signing in again can tell a finished setup from one that was
        // quit part way (services/profileStatus.js).
        onboardedAt: new Date().toISOString(),
        fitnessMetrics: {
          height: calculatedHeight,
          weight: calculatedWeight,
          activityLevel: activityLevel,
          targetGoals: selectedGoals,
          nutritionPreference: nutritionPreference,
          foodAllergies,
          avoidFoods
        },
        preferences: {
          units: isMetric ? 'metric' : 'imperial',
          workoutDaysPerWeek: parseInt(daysPerWeek) || 3,
          preferredDuration: duration,
          preferredTimeOfDay: timeOfDay,
          notifications: {
            workouts: true,
            nutrition: true,
            social: true
          }
        }
      };

      // Set state in store
      useUserStore.setState({
        user: {
          ...user,
          ...profileData
        }
      });

      // Mark onboarding as completed
      completeOnboarding();
      logFinished();

      // Sync user profile to Firestore
      if (user?.uid) {
        await saveProfile(user.uid);
      }

      // Navigate to wherever the person chose - home, or straight into the scan
      router.replace(destination);
    } catch (e) {
      console.error('[Onboarding] Save error:', e);
      // Fallback redirect - always home on error, never into the scan flow
      // with a profile that may not have actually saved
      completeOnboarding();
      logFinished();
      router.replace('/hq');
    }
  };

  const nextStep = () => {
    if (step < 7) setStep(step + 1);
  };

  const prevStep = () => {
    if (step > 1) setStep(step - 1);
  };

  // Render current step helper
  const renderStepContent = () => {
    switch (step) {
      case 1:
        return (
          <View style={styles.stepContainer}>
            <View style={styles.logoContainer}>
              <ZownLogo width={200} label="Zown" style={styles.logoImage} />
              <Text style={styles.taglineText}>OWN THE DAY</Text>
            </View>
            <View style={styles.welcomeInfo}>
              <Text style={styles.titleText}>Let's set up your fitness profile</Text>
              <Text style={styles.descText}>
                We will personalize your workouts, trackers, achievements, and nutrition recommendations based on your profile details.
              </Text>
            </View>
            <TouchableOpacity style={styles.blackButton} onPress={nextStep}>
              <Text style={styles.blackButtonText}>Get Started</Text>
            </TouchableOpacity>
          </View>
        );

      case 2:
        return (
          <View style={styles.stepContainer}>
            <Text style={styles.titleText}>About You</Text>
            <Text style={styles.descText}>Tell us a bit about yourself to begin.</Text>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>FULL NAME</Text>
              <TextInput
                style={styles.textInput}
                placeholder="Carlton Wright"
                placeholderTextColor={'#666666'}
                value={name}
                onChangeText={setName}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>DATE OF BIRTH</Text>
              <TextInput
                style={styles.textInput}
                placeholder="YYYY-MM-DD (e.g. 1995-04-12)"
                placeholderTextColor={'#666666'}
                value={dob}
                onChangeText={(text) => { setDob(text); setDobError(null); }}
                testID="dob-input"
              />
              {dobError ? <Text style={styles.fieldError} testID="dob-error">{dobError}</Text> : null}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>GENDER</Text>
              <View style={styles.segmentedContainer}>
                {['Male', 'Female', 'Prefer not to say'].map((g) => (
                  <TouchableOpacity
                    key={g}
                    style={[styles.segmentButton, gender === g && styles.segmentButtonActive]}
                    onPress={() => setGender(g)}
                  >
                    <Text style={[styles.segmentButtonText, gender === g && styles.segmentButtonTextActive]}>
                      {g}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <TouchableOpacity style={styles.blackButton} onPress={submitAboutYou}>
              <Text style={styles.blackButtonText}>Continue</Text>
            </TouchableOpacity>
          </View>
        );

      case 3:
        return (
          <View style={styles.stepContainer}>
            <Text style={styles.titleText}>Body Metrics</Text>
            <Text style={styles.descText}>Enter your starting measurements.</Text>

            {/* Metric/Imperial toggle */}
            <View style={styles.unitToggleRow}>
              <TouchableOpacity
                style={[styles.unitToggleBtn, isMetric && styles.unitToggleBtnActive]}
                onPress={() => setIsMetric(true)}
              >
                <Text style={[styles.unitToggleText, isMetric && styles.unitToggleTextActive]}>Metric (cm/kg)</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.unitToggleBtn, !isMetric && styles.unitToggleBtnActive]}
                onPress={() => setIsMetric(false)}
              >
                <Text style={[styles.unitToggleText, !isMetric && styles.unitToggleTextActive]}>Imperial (ft/lbs)</Text>
              </TouchableOpacity>
            </View>

            {/* Height Input */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>HEIGHT</Text>
              {isMetric ? (
                <View style={styles.numericInputWrapper}>
                  <TextInput
                    style={styles.numericInput}
                    placeholder="175"
                    placeholderTextColor={'#666666'}
                    keyboardType="numeric"
                    value={heightVal}
                    onChangeText={setHeightVal}
                  />
                  <Text style={styles.inputUnitLabel}>cm</Text>
                </View>
              ) : (
                <View style={styles.imperialHeightRow}>
                  <View style={[styles.numericInputWrapper, { flex: 1 }]}>
                    <TextInput
                      style={styles.numericInput}
                      placeholder="5"
                      placeholderTextColor={'#666666'}
                      keyboardType="numeric"
                      value={heightVal}
                      onChangeText={setHeightVal}
                    />
                    <Text style={styles.inputUnitLabel}>ft</Text>
                  </View>
                  <View style={{ width: 16 }} />
                  <View style={[styles.numericInputWrapper, { flex: 1 }]}>
                    <TextInput
                      style={styles.numericInput}
                      placeholder="7"
                      placeholderTextColor={'#666666'}
                      keyboardType="numeric"
                      value={heightInches}
                      onChangeText={setHeightInches}
                    />
                    <Text style={styles.inputUnitLabel}>in</Text>
                  </View>
                </View>
              )}
            </View>

            {/* Weight Input */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>CURRENT WEIGHT</Text>
              <View style={styles.numericInputWrapper}>
                <TextInput
                  style={styles.numericInput}
                  placeholder={isMetric ? "70" : "150"}
                  placeholderTextColor={'#666666'}
                  keyboardType="numeric"
                  value={weightVal}
                  onChangeText={setWeightVal}
                />
                <Text style={styles.inputUnitLabel}>{isMetric ? "kg" : "lbs"}</Text>
              </View>
            </View>

            {/* Activity Level Selector */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>ACTIVITY LEVEL</Text>
              <ScrollView style={{ maxHeight: 200 }} nestedScrollEnabled>
                {ACTIVITY_LEVELS.map((act) => {
                  const isSel = activityLevel === act.id;
                  return (
                    <TouchableOpacity
                      key={act.id}
                      style={[styles.activityCard, isSel && styles.cardSelected]}
                      onPress={() => setActivityLevel(act.id)}
                    >
                      <Text style={[styles.cardTitle, isSel && styles.cardTitleSelected]}>{act.label}</Text>
                      <Text style={[styles.cardDesc, isSel && styles.cardDescSelected]}>{act.desc}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            <TouchableOpacity style={styles.blackButton} onPress={nextStep}>
              <Text style={styles.blackButtonText}>Continue</Text>
            </TouchableOpacity>
          </View>
        );

      case 4:
        return (
          <View style={styles.stepContainer}>
            <Text style={styles.titleText}>Your Goals</Text>
            <Text style={styles.descText}>Select up to 3 goals for personalizing your tracking.</Text>

            <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.goalsGrid}>
              {GOALS.map((goal) => {
                const isSel = selectedGoals.includes(goal.id);
                return (
                  <TouchableOpacity
                    key={goal.id}
                    style={[styles.goalCard, isSel && styles.cardSelected]}
                    onPress={() => toggleGoal(goal.id)}
                  >
                    <Text style={styles.goalIcon}>{goal.icon}</Text>
                    <Text style={[styles.goalLabel, isSel && styles.goalLabelSelected]}>{goal.label}</Text>
                  </TouchableOpacity>
                );
              })}

              <Text style={styles.nutritionPrefLabel}>Nutrition Preference</Text>
              <View style={styles.pillsRow}>
                {NUTRITION_PREFERENCES.map((pref) => {
                  const isSel = nutritionPreference === pref.id;
                  return (
                    <TouchableOpacity
                      key={pref.id}
                      style={[styles.pillBtn, isSel && styles.pillBtnActive]}
                      onPress={() => setNutritionPreference(pref.id)}
                    >
                      <Text style={[styles.pillText, isSel && styles.pillTextActive]}>
                        {pref.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.nutritionPrefLabel}>Food Allergies & Intolerances</Text>
              <Text style={[styles.nutritionPrefLabel, { fontSize: 12, fontWeight: '400', marginTop: 0 }]}>
                Used to filter recipe suggestions. Always check ingredient labels yourself.
              </Text>
              <View style={styles.pillsRow}>
                {ALLERGY_OPTIONS.map((a) => {
                  const isSel = foodAllergies.includes(a.id);
                  return (
                    <TouchableOpacity
                      key={a.id}
                      style={[styles.pillBtn, isSel && styles.pillBtnActive]}
                      onPress={() => toggleInList(setFoodAllergies, a.id)}
                    >
                      <Text style={[styles.pillText, isSel && styles.pillTextActive]}>{a.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.nutritionPrefLabel}>Foods You Avoid</Text>
              <View style={styles.pillsRow}>
                {AVOID_OPTIONS.map((f) => {
                  const isSel = avoidFoods.includes(f.id);
                  return (
                    <TouchableOpacity
                      key={f.id}
                      style={[styles.pillBtn, isSel && styles.pillBtnActive]}
                      onPress={() => toggleInList(setAvoidFoods, f.id)}
                    >
                      <Text style={[styles.pillText, isSel && styles.pillTextActive]}>{f.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>

            <TouchableOpacity
              style={[styles.blackButton, selectedGoals.length === 0 && styles.btnDisabled]}
              disabled={selectedGoals.length === 0}
              onPress={nextStep}
            >
              <Text style={styles.blackButtonText}>Continue</Text>
            </TouchableOpacity>
          </View>
        );

      case 5:
        return (
          <View style={styles.stepContainer}>
            <Text style={styles.titleText}>Preferences</Text>
            <Text style={styles.descText}>How and when do you prefer to exercise?</Text>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>WORKOUT DAYS PER WEEK</Text>
              <View style={styles.pillsRow}>
                {['1', '2', '3', '4', '5', '6', '7'].map((d) => (
                  <TouchableOpacity
                    key={d}
                    style={[styles.pillBtn, daysPerWeek === d && styles.pillBtnActive]}
                    onPress={() => setDaysPerWeek(d)}
                  >
                    <Text style={[styles.pillText, daysPerWeek === d && styles.pillTextActive]}>{d}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>PREFERRED WORKOUT DURATION</Text>
              <View style={styles.pillsRow}>
                {['15min', '30min', '45min', '60min+'].map((dur) => (
                  <TouchableOpacity
                    key={dur}
                    style={[styles.pillBtn, duration === dur && styles.pillBtnActive]}
                    onPress={() => setDuration(dur)}
                  >
                    <Text style={[styles.pillText, duration === dur && styles.pillTextActive]}>{dur}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>PREFERRED TIME OF DAY</Text>
              <View style={styles.pillsRow}>
                {['Morning', 'Afternoon', 'Evening'].map((t) => (
                  <TouchableOpacity
                    key={t}
                    style={[styles.pillBtn, timeOfDay === t && styles.pillBtnActive]}
                    onPress={() => setTimeOfDay(t)}
                  >
                    <Text style={[styles.pillText, timeOfDay === t && styles.pillTextActive]}>{t}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <TouchableOpacity style={styles.blackButton} onPress={nextStep}>
              <Text style={styles.blackButtonText}>Continue</Text>
            </TouchableOpacity>
          </View>
        );

      case 6:
        return (
          <View style={styles.stepContainer}>
            <View style={styles.successCelebration}>
              <Text style={styles.celebrationIcon}>🎉</Text>
              <Text style={styles.titleText}>All Set!</Text>
              <Text style={styles.descText}>Your profile is ready to go.</Text>
            </View>

            <View style={styles.summaryCard}>
              <Text style={styles.summaryTitle}>PROFILE SUMMARY</Text>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Name</Text>
                <Text style={styles.summaryValue}>{name || 'Not provided'}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Goals Selected</Text>
                <Text style={styles.summaryValue}>{selectedGoals.length} goals</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Weekly Routine</Text>
                <Text style={styles.summaryValue}>{daysPerWeek} days/week, {duration}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Units</Text>
                <Text style={styles.summaryValue}>{isMetric ? 'Metric' : 'Imperial'}</Text>
              </View>
            </View>

            <TouchableOpacity style={styles.blackButton} onPress={nextStep}>
              <Text style={styles.blackButtonText}>Continue</Text>
            </TouchableOpacity>
          </View>
        );

      case 7:
        return (
          <View style={styles.stepContainer}>
            <View style={styles.successCelebration}>
              <Text style={styles.celebrationIcon}>🌗</Text>
              <Text style={styles.titleText}>Create your Shadow</Text>
              <Text style={styles.descText}>
                Your Shadow is a living record of your training — a 3D avatar
                that reflects real changes in your body as you put in the work.
                A quick scan gives it a real starting point. You can always do
                this later from your profile instead.
              </Text>
            </View>

            <TouchableOpacity
              style={styles.blackButton}
              onPress={() => handleFinish('/body-scan/capture')}
            >
              <Text style={styles.blackButtonText}>Scan Now</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.skipButton}
              onPress={() => handleFinish('/hq')}
            >
              <Text style={styles.skipButtonText}>Skip for now</Text>
            </TouchableOpacity>
          </View>
        );

      default:
        return null;
    }
  };

  // Under 13: nothing else of onboarding is shown, only what happened to the account and a way out.
  if (underage) {
    return (
      <View style={styles.container} testID="underage-screen">
        <StatusBar barStyle="dark-content" />
        <View style={styles.underageBody}>
          <Text style={styles.titleText}>{UNDERAGE_TITLE}</Text>
          {underage === 'working' ? (
            <Text style={styles.descText}>Removing the account you just made...</Text>
          ) : (
            <>
              <Text style={styles.descText}>{UNDERAGE_MESSAGES[underage]}</Text>
              <TouchableOpacity style={styles.blackButton} onPress={() => router.replace('/auth/login')}>
                <Text style={styles.blackButtonText}>OK</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      
      {/* Header bar with Back button and progress dots */}
      <View style={styles.headerBar}>
        {step > 1 && step < 7 ? (
          <TouchableOpacity style={styles.backBtn} onPress={prevStep} accessibilityRole="button" accessibilityLabel="Back">
            <ChevronLeft size={24} color={'#000000'} />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 40 }} />
        )}
        
        {/* Progress Dots */}
        <View style={styles.progressDotsContainer}>
          {[1, 2, 3, 4, 5, 6, 7].map((i) => (
            <View
              key={i}
              style={[
                styles.progressDot,
                step === i && styles.progressDotActive,
                step > i && styles.progressDotCompleted
              ]}
            />
          ))}
        </View>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {renderStepContent()}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 50,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E5'
  },
  backBtn: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center'
  },
  progressDotsContainer: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  progressDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#E5E5E5',
    marginHorizontal: 4
  },
  progressDotActive: {
    width: 16,
    backgroundColor: '#000000'
  },
  progressDotCompleted: {
    backgroundColor: '#E0E0E0'
  },
  scrollContent: {
    flexGrow: 1,
  },
  stepContainer: {
    flex: 1,
    padding: 24,
    justifyContent: 'space-between'
  },
  logoContainer: {
    alignItems: 'center',
    marginTop: 40,
    marginBottom: 40
  },
  logoImage: { marginTop: 0, marginBottom: 0 },
  taglineText: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 6,
    color: '#666666',
    marginTop: 8
  },
  welcomeInfo: {
    marginBottom: 40
  },
  titleText: {
    fontSize: 28,
    fontWeight: '800',
    color: '#000000',
    marginBottom: 12,
    lineHeight: 34
  },
  fieldError: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 18,
    color: '#B00020'
  },
  underageBody: {
    flex: 1,
    padding: 24,
    justifyContent: 'center'
  },
  descText: {
    fontSize: 15,
    color: '#666666',
    lineHeight: 22,
    marginBottom: 24
  },
  blackButton: {
    backgroundColor: '#000000',
    borderRadius: 30,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 24,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 }, // shadow stays black - correct on any bg
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 4
  },
  blackButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700'
  },
  btnDisabled: {
    opacity: 0.5
  },
  skipButton: {
    alignItems: 'center',
    paddingVertical: 16,
    marginTop: 12
  },
  skipButtonText: {
    color: '#666666',
    fontSize: 15,
    fontWeight: '600'
  },
  inputGroup: {
    marginBottom: 24
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#666666',
    letterSpacing: 1.5,
    marginBottom: 8
  },
  textInput: {
    backgroundColor: '#F5F5F5',
    borderWidth: 1,
    borderColor: '#E5E5E5',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: '#000000'
  },
  segmentedContainer: {
    flexDirection: 'row',
    backgroundColor: '#F5F5F5',
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: '#E5E5E5'
  },
  segmentButton: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 8
  },
  segmentButtonActive: {
    backgroundColor: '#000000'
  },
  segmentButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666666'
  },
  segmentButtonTextActive: {
    color: '#FFFFFF'
  },
  unitToggleRow: {
    flexDirection: 'row',
    marginBottom: 24,
    backgroundColor: '#F5F5F5',
    borderRadius: 12,
    padding: 4
  },
  unitToggleBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 8
  },
  unitToggleBtnActive: {
    backgroundColor: '#000000'
  },
  unitToggleText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#666666'
  },
  unitToggleTextActive: {
    color: '#FFFFFF'
  },
  numericInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F5F5',
    borderWidth: 1,
    borderColor: '#E5E5E5',
    borderRadius: 12,
    paddingHorizontal: 16
  },
  numericInput: {
    flex: 1,
    paddingVertical: 16,
    fontSize: 16,
    color: '#000000'
  },
  inputUnitLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#666666'
  },
  imperialHeightRow: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  activityCard: {
    backgroundColor: '#F5F5F5',
    borderWidth: 1,
    borderColor: '#E5E5E5',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12
  },
  cardSelected: {
    backgroundColor: '#000000',
    borderColor: '#000000'
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#000000',
    marginBottom: 4
  },
  cardTitleSelected: {
    color: '#FFFFFF'
  },
  cardDesc: {
    fontSize: 12,
    color: '#666666',
    lineHeight: 16
  },
  cardDescSelected: {
    color: '#F0F0F0'
  },
  goalsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingBottom: 16
  },
  goalCard: {
    width: (width - 64) / 2,
    backgroundColor: '#F5F5F5',
    borderWidth: 1,
    borderColor: '#E5E5E5',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    alignItems: 'center',
    justifyContent: 'center'
  },
  goalIcon: {
    fontSize: 32,
    marginBottom: 12
  },
  goalLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#000000',
    textAlign: 'center'
  },
  goalLabelSelected: {
    color: '#FFFFFF'
  },
  nutritionPrefLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#000000',
    marginTop: 8,
    marginBottom: 4,
    width: '100%'
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8
  },
  pillBtn: {
    backgroundColor: '#F5F5F5',
    borderWidth: 1,
    borderColor: '#E5E5E5',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 24,
    minWidth: 44,
    alignItems: 'center'
  },
  pillBtnActive: {
    backgroundColor: '#000000',
    borderColor: '#000000'
  },
  pillText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666666'
  },
  pillTextActive: {
    color: '#FFFFFF'
  },
  successCelebration: {
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 20
  },
  celebrationIcon: {
    fontSize: 64,
    marginBottom: 16
  },
  summaryCard: {
    backgroundColor: '#F5F5F5',
    borderWidth: 1,
    borderColor: '#E5E5E5',
    borderRadius: 16,
    padding: 20,
    marginVertical: 16
  },
  summaryTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#666666',
    letterSpacing: 1.5,
    marginBottom: 16
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E5'
  },
  summaryLabel: {
    fontSize: 14,
    color: '#666666'
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#000000'
  }
});

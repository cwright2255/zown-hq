import React, { useState, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Platform, SafeAreaView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import { X, Camera, RotateCcw, Loader2, CheckCircle } from 'lucide-react-native';
import Colors from '@/constants/colors';
import Card from '@/components/Card';
import Button from '@/components/Button';
import ScreenHeader from '@/components/ScreenHeader';
import { askLLM, parseJsonObject } from '@/services/llmClient';
import { upgradeFromError } from '@/lib/upgradePrompt';
import PaywallGate from '@/components/PaywallGate';

// Resolves to the file as a data URL (data:...;base64,...).
const readAsDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('Could not read the photo'));
    reader.readAsDataURL(blob);
  });

function FoodScanScreen() {
  // The meal the food was being added to (if any), carried through to the log screen.
  const { mealId } = useLocalSearchParams();
  const [facing, setFacing] = useState('back');
  const [permission, requestPermission] = useCameraPermissions();
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState(null);
  const cameraRef = useRef(null);
  const insets = useSafeAreaInsets();

  const toggleCameraFacing = useCallback(() => {
    setFacing((current) => current === 'back' ? 'front' : 'back');
  }, []);

  const analyzeFood = useCallback(async (imageUri) => {
    setIsAnalyzing(true);

    try {
      // The photo goes to the AI as a data URL. It is read as base64 and given a
      // JPEG label, because the camera's picture is a JPEG and the AI rejects
      // data URLs with any other type.
      const blob = await (await fetch(imageUri)).blob();
      const dataUrl = await readAsDataUrl(blob);
      const base64Image = String(dataUrl).split(',')[1];

      const completion = await askLLM([
        {
          role: 'system',
          content: 'You are a nutrition expert. Analyze the food in the image and provide detailed nutritional information. Return ONLY a JSON object with: name, confidence (0-1), calories, protein, carbs, fat (all per 100g), and servingSize. If you cannot identify food, return null.'
        },
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Analyze this food image and provide nutritional information.' },
            { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${base64Image}` } }
          ]
        }
      ], { kind: 'mealScan' });

      const foodData = parseJsonObject(completion);
      if (foodData && foodData.name) {
        setAnalysisResult(foodData);
      } else {
        Alert.alert('Analysis Failed', 'Could not identify food in the image. Please try again with a clearer photo.');
      }
    } catch (error) {
      console.error('Food photo analysis failed:', error);
      // The AI messages are used up: say so, and offer the plans when there is a higher one, and a message pack whatever the plan (as the Coach does).
      const limit = upgradeFromError(error);
      if (limit) {
        const morePacks = { text: 'Get more messages', onPress: () => router.push({ pathname: '/paywall', params: { section: 'messages' } }) };
        Alert.alert(
          'AI messages used up',
          limit.message,
          limit.needs
            ? [{ text: 'Not now', style: 'cancel' }, { text: 'See plans', onPress: () => router.push('/paywall') }, morePacks]
            : [{ text: 'Not now', style: 'cancel' }, morePacks]
        );
      } else {
        Alert.alert('Analysis Failed', 'Failed to analyze the image. Please check your connection and try again.');
      }
    } finally {
      setIsAnalyzing(false);
    }
  }, []);

  const takePicture = useCallback(async () => {
    if (!cameraRef.current) return;

    try {
      console.log('Taking picture...');
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.5,
        base64: false
      });

      if (photo?.uri) {
        console.log('Photo taken:', photo.uri);
        await analyzeFood(photo.uri);
      }
    } catch (error) {
      console.error('Failed to take picture:', error);
      Alert.alert('Camera Error', 'Failed to take picture. Please try again.');
    }
  }, [analyzeFood]);

  const addToMeal = useCallback(() => {
    if (!analysisResult) return;

    // The numbers are per 100 g (that is what the AI is asked for), so that is the serving.
    // Straight to the log screen (servings and meal), not back to search.
    router.replace({
      pathname: '/nutrition/food/scanned',
      params: {
        scannedFood: JSON.stringify({ ...analysisResult, servingSize: '100g' }),
        ...(mealId ? { mealId: String(mealId) } : {})
      }
    });
  }, [analysisResult, mealId]);

  const retryAnalysis = useCallback(() => {
    setAnalysisResult(null);
  }, []);

  if (!permission) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <Loader2 size={32} color={Colors.primary} />
          <Text style={styles.loadingText}>Loading camera...</Text>
        </View>
      </SafeAreaView>);

  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.permissionContainer}>
          <Camera size={64} color={Colors.text.secondary} />
          <Text style={styles.permissionTitle}>Camera Permission Required</Text>
          <Text style={styles.permissionText}>
            We need access to your camera to scan and identify food items for nutrition tracking.
          </Text>
          <Button
            title="Grant Permission"
            onPress={requestPermission}
            style={styles.permissionButton} />
          
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
            
            <Text style={styles.backButtonText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>);

  }

  if (analysisResult) {
    // ScreenHeader pads the top by itself, so only the bottom is padded here.
    return (
      <View style={[styles.container, { paddingBottom: insets.bottom }]}>
        <ScreenHeader title="Food Identified" showBack />
        
        <View style={styles.resultContainer}>
          <Card variant="elevated" style={styles.resultCard}>
            <View style={styles.successIcon}>
              <CheckCircle size={48} color={Colors.success} />
            </View>
            
            <Text style={styles.foodName}>{analysisResult.name}</Text>
            <Text style={styles.confidence}>
              Confidence: {Math.round(analysisResult.confidence * 100)}%
            </Text>
            
            <View style={styles.nutritionInfo}>
              <Text style={styles.nutritionTitle}>Nutrition (per 100g)</Text>
              
              <View style={styles.nutritionGrid}>
                <View style={styles.nutritionItem}>
                  <Text style={styles.nutritionValue}>{analysisResult.calories}</Text>
                  <Text style={styles.nutritionLabel}>Calories</Text>
                </View>
                
                <View style={styles.nutritionItem}>
                  <Text style={styles.nutritionValue}>{analysisResult.protein}g</Text>
                  <Text style={styles.nutritionLabel}>Protein</Text>
                </View>
                
                <View style={styles.nutritionItem}>
                  <Text style={styles.nutritionValue}>{analysisResult.carbs}g</Text>
                  <Text style={styles.nutritionLabel}>Carbs</Text>
                </View>
                
                <View style={styles.nutritionItem}>
                  <Text style={styles.nutritionValue}>{analysisResult.fat}g</Text>
                  <Text style={styles.nutritionLabel}>Fat</Text>
                </View>
              </View>
            </View>
            
            <View style={styles.actionButtons}>
              <Button
                title="Add to Meal"
                onPress={addToMeal}
                style={styles.addButton} />
              
              
              <TouchableOpacity
                style={styles.retryButton}
                onPress={retryAnalysis}>
                
                <Text style={styles.retryButtonText}>Scan Again</Text>
              </TouchableOpacity>
            </View>
          </Card>
        </View>
      </View>);

  }

  // Real full-bleed camera view, deliberately NOT wrapped in SafeAreaView
  // here (unlike the other states above) - the camera should extend all
  // the way to every edge of the screen, including behind the home
  // indicator area. A SafeAreaView here reserves that bottom strip for
  // padding, which left the container's background color visibly
  // showing through underneath the camera instead of the camera filling
  // it. The header below is absolutely positioned over the camera and
  // gets its own real top inset directly, since it can't inherit one
  // from a SafeAreaView it's no longer inside.
  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Scan Food"
        showBack
        transparent
        rightAction={
          <TouchableOpacity onPress={toggleCameraFacing} hitSlop={8}>
            <RotateCcw size={22} color="#FFFFFF" />
          </TouchableOpacity>
        }
      />
      
      {Platform.OS !== 'web' ?
      <CameraView
        ref={cameraRef}
        style={styles.camera}
        facing={facing}>
        
          <View style={styles.cameraOverlay}>
            <View style={styles.scanFrame} />
            
            <View style={styles.instructionContainer}>
              <Text style={styles.instructionText}>
                Point your camera at food and tap the capture button
              </Text>
            </View>
            
            <View style={[styles.cameraControls, { paddingBottom: insets.bottom + 20 }]}>
              {isAnalyzing ?
            <View style={styles.analyzingContainer}>
                  <Loader2 size={32} color={Colors.text.inverse} />
                  <Text style={styles.analyzingText}>Analyzing food...</Text>
                </View> :

            <TouchableOpacity
              testID="scan-capture"
              style={styles.captureButton}
              onPress={takePicture}>
              
                  <View style={styles.captureButtonInner} />
                </TouchableOpacity>
            }
            </View>
          </View>
        </CameraView> :

      <View style={styles.webFallback}>
          <Camera size={64} color={Colors.text.secondary} />
          <Text style={styles.webFallbackTitle}>Camera Not Available</Text>
          <Text style={styles.webFallbackText}>
            Food scanning is not available on web. Please use the mobile app for this feature.
          </Text>
          <Button
          title="Go Back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={styles.webFallbackButton} />
        
        </View>
      }
    </View>);

}

// The meal photo scanner is part of Pro: the screen above is shown to anyone whose plan includes it, and everyone else gets the lock.
// The server refuses the photo request too (functions/src/aiQuota.js).
export default function FoodScanRoute() {
  return (
    <PaywallGate feature="mealPhotoScan">
      <FoodScanScreen />
    </PaywallGate>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF'
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Colors.spacing.lg,
    paddingBottom: Colors.spacing.md,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: Colors.radius.large,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center'
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.text.inverse
  },
  flipButton: {
    width: 40,
    height: 40,
    borderRadius: Colors.radius.large,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center'
  },
  placeholder: {
    width: 40
  },
  camera: {
    flex: 1
  },
  cameraOverlay: {
    flex: 1,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 100,
    paddingBottom: 50
  },
  scanFrame: {
    width: 250,
    height: 250,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    borderRadius: Colors.radius.large,
    backgroundColor: 'transparent'
  },
  instructionContainer: {
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    paddingHorizontal: Colors.spacing.lg,
    paddingVertical: Colors.spacing.md,
    borderRadius: Colors.radius.large,
    marginHorizontal: Colors.spacing.lg
  },
  instructionText: {
    color: Colors.text.inverse,
    fontSize: 16,
    textAlign: 'center',
    fontWeight: '500'
  },
  cameraControls: {
    alignItems: 'center'
  },
  captureButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.text.inverse,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: Colors.primary
  },
  captureButtonInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.primary
  },
  analyzingContainer: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    paddingHorizontal: Colors.spacing.lg,
    paddingVertical: Colors.spacing.md,
    borderRadius: Colors.radius.large
  },
  analyzingText: {
    color: Colors.text.inverse,
    fontSize: 16,
    marginTop: Colors.spacing.sm,
    fontWeight: '500'
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center'
  },
  loadingText: {
    fontSize: 16,
    color: Colors.text.secondary,
    marginTop: Colors.spacing.md
  },
  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Colors.spacing.xl
  },
  permissionTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: Colors.text.primary,
    marginTop: Colors.spacing.lg,
    marginBottom: Colors.spacing.md,
    textAlign: 'center'
  },
  permissionText: {
    fontSize: 16,
    color: Colors.text.secondary,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: Colors.spacing.xl
  },
  permissionButton: {
    marginBottom: Colors.spacing.lg
  },
  backButton: {
    paddingVertical: Colors.spacing.md
  },
  backButtonText: {
    fontSize: 16,
    color: Colors.primary,
    fontWeight: '500'
  },
  resultContainer: {
    flex: 1,
    padding: Colors.spacing.lg,
    justifyContent: 'center'
  },
  resultCard: {
    padding: Colors.spacing.xl,
    alignItems: 'center'
  },
  successIcon: {
    marginBottom: Colors.spacing.lg
  },
  foodName: {
    fontSize: 24,
    fontWeight: '700',
    color: Colors.text.primary,
    textAlign: 'center',
    marginBottom: Colors.spacing.sm
  },
  confidence: {
    fontSize: 16,
    color: Colors.text.secondary,
    marginBottom: Colors.spacing.xl
  },
  nutritionInfo: {
    width: '100%',
    marginBottom: Colors.spacing.xl
  },
  nutritionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.text.primary,
    marginBottom: Colors.spacing.lg,
    textAlign: 'center'
  },
  nutritionGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around'
  },
  nutritionItem: {
    alignItems: 'center'
  },
  nutritionValue: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.primary,
    marginBottom: Colors.spacing.xs
  },
  nutritionLabel: {
    fontSize: 14,
    color: Colors.text.secondary
  },
  actionButtons: {
    width: '100%',
    gap: Colors.spacing.md
  },
  addButton: {
    marginBottom: 0
  },
  retryButton: {
    paddingVertical: Colors.spacing.md,
    alignItems: 'center'
  },
  retryButtonText: {
    fontSize: 16,
    color: Colors.primary,
    fontWeight: '500'
  },
  webFallback: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Colors.spacing.xl
  },
  webFallbackTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: Colors.text.primary,
    marginTop: Colors.spacing.lg,
    marginBottom: Colors.spacing.md,
    textAlign: 'center'
  },
  webFallbackText: {
    fontSize: 16,
    color: Colors.text.secondary,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: Colors.spacing.xl
  },
  webFallbackButton: {
    marginBottom: 0
  }
});

import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, Alert, KeyboardAvoidingView, Platform, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, Stack } from 'expo-router';
import { ChevronLeft, Mail } from 'lucide-react-native';
import { radius, spacing, typography } from '@/constants/theme';
import PrimaryButton from '@/components/PrimaryButton';
import { authService } from '@/services/authService';
import { tokens } from '../../../theme/tokens';
import ZownLogo from '@/components/ZownLogo';



export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);

  const handleReset = async () => {
    if (!email) {
      Alert.alert('Error', 'Enter your email');
      return;
    }
    setLoading(true);
    try {
      await authService.sendPasswordReset(email);
      Alert.alert('Email sent', 'Check your inbox for reset instructions.');
      (router.canGoBack() ? router.back() : router.replace('/'));
    } catch (error) {
      console.error('[ForgotPassword] Failed', error);
      Alert.alert('Reset Failed', error?.message || 'Please try again');
    } finally {
      setLoading(false);
    }
  };

  const handleBack = () => {
    if (router.canGoBack()) return (router.canGoBack() ? router.back() : router.replace('/'));
    router.replace('/auth/login');
  };

  return (
    <SafeAreaView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={handleBack} hitSlop={8}>
          <ChevronLeft size={24} color={'#000000'} />
        </TouchableOpacity>
        <ZownLogo width={112} label="Zown HQ" style={styles.logo} />
        <View style={styles.backBtn} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>Reset password</Text>
          <Text style={styles.subtitle}>We'll send a link to your email</Text>

          <View style={styles.inputRow}>
            <Mail size={18} color={'#666666'} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="Email"
              placeholderTextColor={'#666666'}
              keyboardType="email-address"
              autoCapitalize="none"
              value={email}
              onChangeText={setEmail}
            />
          </View>

          <PrimaryButton
            title="Send Reset Link"
            onPress={handleReset}
            loading={loading}
            style={styles.submit}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    minHeight: 56,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: { marginTop: 0, marginBottom: 0 },
  keyboardView: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xxl,
  },
  title: { ...typography.h1, color: '#000000', marginBottom: spacing.sm },
  subtitle: { ...typography.bodySmall, color: '#666666', marginBottom: spacing.xl },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F5F5',
    borderWidth: 1,
    borderColor: '#E5E5E5',
    borderRadius: radius.md,
    paddingHorizontal: spacing.base,
    height: 56,
    marginBottom: spacing.base,
  },
  inputIcon: { marginRight: spacing.md },
  input: { flex: 1, fontSize: 16, color: '#000000' },
  submit: { marginTop: spacing.sm },
});

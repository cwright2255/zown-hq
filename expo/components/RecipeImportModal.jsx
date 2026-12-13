import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, Alert, ActivityIndicator, Modal, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { X, Link, FileText } from 'lucide-react-native';
import Colors from '@/constants/colors';
import Button from '@/components/Button';
import recipeExtractionService from '@/services/recipeExtractionService';
import { useRecipeStore } from '@/store/recipeStore';
import { useUserStore } from '@/store/userStore';

export default function RecipeImportModal({ visible, onClose, onSuccess }) {
  const [activeTab, setActiveTab] = useState('url');
  const [urlInput, setUrlInput] = useState('');
  const [textInput, setTextInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const { addRecipe } = useRecipeStore();
  const { user } = useUserStore();

  const handleImportFromUrl = async () => {
    if (!urlInput.trim()) {
      Alert.alert('Error', 'Please enter a valid URL');
      return;
    }

    const trimmedUrl = urlInput.trim();
    setIsLoading(true);
    try {
      const extractedRecipe = await recipeExtractionService.extractRecipeFromUrl(trimmedUrl);

      if (extractedRecipe) {
        await addRecipe(extractedRecipe, user?.uid);
        Alert.alert('Success', 'Recipe imported successfully!');
        setUrlInput('');
        onSuccess?.();
        onClose();
      } else {
        // Temporary diagnostic: this app's own extraction for
        // Instagram/Pinterest is verified working via direct testing
        // outside the app, but has failed when actually run inside the
        // app itself, for a reason not yet understood - see
        // services/recipeExtractionService.js's lastDiagnostic. Surfaced
        // directly here so a real, in-app failure reveals its exact
        // cause (HTTP status, response shape, etc.) instead of just
        // that it failed, without needing a remote debugger attached.
        const platform = recipeExtractionService.detectPlatform(trimmedUrl);
        const diagnostic = recipeExtractionService.getLastDiagnostic();
        if (platform === 'instagram') {
          Alert.alert(
            'Instagram Links Need a Little Help',
            `Instagram doesn't let apps read a post's caption automatically. Open the post, copy the caption, then use the "From Text" tab above to paste it in.${diagnostic ? `\n\nDiagnostic: ${diagnostic}` : ''}`,
            [
              { text: 'Switch to From Text', onPress: () => setActiveTab('text') },
              { text: 'Cancel', style: 'cancel' },
            ]
          );
        } else {
          Alert.alert(
            'No Recipe Found',
            `Could not extract a recipe from this URL. Please try a different link or enter the recipe manually.${diagnostic ? `\n\nDiagnostic: ${diagnostic}` : ''}`
          );
        }
      }
    } catch (error) {
      console.error('Error importing recipe:', error);
      Alert.alert('Error', 'Failed to import recipe. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleImportFromText = async () => {
    if (!textInput.trim()) {
      Alert.alert('Error', 'Please enter recipe text');
      return;
    }

    setIsLoading(true);
    try {
      const extractedRecipe = await recipeExtractionService.extractRecipeFromText(textInput.trim());

      if (extractedRecipe) {
        await addRecipe(extractedRecipe, user?.uid);
        Alert.alert('Success', 'Recipe imported successfully!');
        setTextInput('');
        onSuccess?.();
        onClose();
      } else {
        Alert.alert('No Recipe Found', 'Could not extract a recipe from this text. Please make sure it contains ingredients and instructions.');
      }
    } catch (error) {
      console.error('Error importing recipe:', error);
      Alert.alert('Error', 'Failed to import recipe. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      const clipboardContent = await recipeExtractionService.handleSharedContent();
      if (clipboardContent) {
        if (activeTab === 'url') {
          setUrlInput(clipboardContent);
        } else {
          setTextInput(clipboardContent);
        }
      }
    } catch (error) {
      console.error('Error pasting from clipboard:', error);
      Alert.alert('Error', 'Failed to paste from clipboard');
    }
  };

  const resetModal = () => {
    setUrlInput('');
    setTextInput('');
    setActiveTab('url');
    setIsLoading(false);
  };

  const handleClose = () => {
    resetModal();
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}>
      
      {/* The Import button is pinned under the inputs and the keyboard pushes the whole sheet up, so the button is never behind it. */}
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <Text style={styles.title}>Import Recipe</Text>
          <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
            <X size={24} color={Colors.text.primary} />
          </TouchableOpacity>
        </View>

        <View style={styles.tabContainer}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'url' && styles.activeTab]}
            onPress={() => setActiveTab('url')}>
            
            <Link size={20} color={activeTab === 'url' ? Colors.primary : Colors.text.secondary} />
            <Text style={[styles.tabText, activeTab === 'url' && styles.activeTabText]}>
              From URL
            </Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={[styles.tab, activeTab === 'text' && styles.activeTab]}
            onPress={() => setActiveTab('text')}>
            
            <FileText size={20} color={activeTab === 'text' ? Colors.primary : Colors.text.secondary} />
            <Text style={[styles.tabText, activeTab === 'text' && styles.activeTabText]}>
              From Text
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          testID="import-scroll"
          style={styles.scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}>
          {activeTab === 'url' ?
          <View style={styles.inputSection}>
              <Text style={styles.label}>Social Media URL</Text>
              <Text style={styles.description}>
                Paste a link from Instagram, TikTok, YouTube, Pinterest, or any recipe website
              </Text>
              
              <View style={styles.inputContainer}>
                <TextInput
                style={styles.textInput}
                placeholder="https://instagram.com/p/recipe-post..."
                value={urlInput}
                onChangeText={setUrlInput}
                placeholderTextColor={Colors.text.tertiary}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url" />
              
                <TouchableOpacity
                testID="import-paste-url"
                style={styles.pasteButton}
                onPress={handlePasteFromClipboard}>
                
                  <Text style={styles.pasteButtonText}>Paste</Text>
                </TouchableOpacity>
              </View>

            </View> :

          <View style={styles.inputSection}>
              <Text style={styles.label}>Recipe Text</Text>
              <Text style={styles.description}>
                Paste or type the recipe text including ingredients and instructions
              </Text>
              
              <View style={styles.textAreaContainer}>
                <TextInput
                style={styles.textArea}
                placeholder="Ingredients:&#10;- 2 cups flour&#10;- 1 cup sugar&#10;&#10;Instructions:&#10;1. Mix ingredients..."
                value={textInput}
                onChangeText={setTextInput}
                placeholderTextColor={Colors.text.tertiary}
                multiline
                numberOfLines={10}
                textAlignVertical="top" />
              
                <TouchableOpacity
                testID="import-paste-text"
                style={[styles.pasteButton, styles.pasteButtonBelow]}
                onPress={handlePasteFromClipboard}>
                
                  <Text style={styles.pasteButtonText}>Paste</Text>
                </TouchableOpacity>
              </View>

            </View>
          }

          {isLoading &&
          <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={Colors.primary} />
              <Text style={styles.loadingText}>
                Analyzing content and extracting recipe...
              </Text>
            </View>
          }

          <View style={styles.supportedPlatforms}>
            <Text style={styles.supportedTitle}>Supported Platforms</Text>
            <Text style={styles.supportedText}>
              Instagram, TikTok, YouTube, Pinterest, Facebook, Recipe Websites
            </Text>
          </View>
        </ScrollView>

        <View testID="import-action-bar" style={styles.actionBar}>
          <Button
            title={isLoading ? 'Extracting Recipe...' : 'Import Recipe'}
            onPress={activeTab === 'url' ? handleImportFromUrl : handleImportFromText}
            testID="import-submit"
            disabled={isLoading || !(activeTab === 'url' ? urlInput : textInput).trim()} />
        </View>
      </KeyboardAvoidingView>
    </Modal>);

}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.text.primary
  },
  closeButton: {
    padding: 4
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: Colors.card,
    marginHorizontal: 20,
    marginTop: 20,
    borderRadius: 12,
    padding: 4
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    gap: 8
  },
  activeTab: {
    backgroundColor: Colors.background,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2
  },
  tabText: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.text.secondary
  },
  activeTabText: {
    color: Colors.primary
  },
  scroll: {
    flex: 1
  },
  content: {
    flexGrow: 1,
    padding: 20
  },
  inputSection: {
    flexShrink: 0
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.text.primary,
    marginBottom: 8
  },
  description: {
    fontSize: 14,
    color: Colors.text.secondary,
    marginBottom: 20,
    lineHeight: 20
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24
  },
  textInput: {
    flex: 1,
    height: 48,
    backgroundColor: Colors.card,
    borderRadius: 12,
    paddingHorizontal: 16,
    fontSize: 16,
    color: Colors.text.primary,
    borderWidth: 1,
    borderColor: Colors.border
  },
  pasteButton: {
    marginLeft: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: Colors.primary,
    borderRadius: 8
  },
  pasteButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.text.inverse
  },
  // The Paste button under the text box, at its right edge. (It used to sit in the box's column with the left margin it has beside the
  // link box, so it started 12 points in and ran past the box's right edge.)
  pasteButtonBelow: {
    alignSelf: 'flex-end',
    marginLeft: 0,
    marginTop: 10
  },
  textAreaContainer: {
    marginBottom: 8
  },
  textArea: {
    backgroundColor: Colors.card,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: Colors.text.primary,
    borderWidth: 1,
    borderColor: Colors.border,
    minHeight: 200
  },
  // Under the scrolling inputs, above the keyboard: the one Import Recipe button for both tabs.
  actionBar: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background
  },
  loadingContainer: {
    alignItems: 'center',
    marginTop: 32
  },
  loadingText: {
    fontSize: 14,
    color: Colors.text.secondary,
    marginTop: 12,
    textAlign: 'center'
  },
  supportedPlatforms: {
    marginTop: 'auto',
    paddingTop: 20
  },
  supportedTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.text.primary,
    marginBottom: 4
  },
  supportedText: {
    fontSize: 12,
    color: Colors.text.secondary
  }
});
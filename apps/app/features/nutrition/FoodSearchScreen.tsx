import { searchFoodItems, type GymSupabaseClient, type PersistedFoodItem } from 'api-client';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, placeholderColor } from '../../theme/theme';

export interface FoodSearchScreenProps {
  client: GymSupabaseClient;
  onSelectFood: (food: PersistedFoodItem) => void;
  onCancel: () => void;
}

/** FR-7.1/UX-7: free-text food search, one of the two primary logging paths (search/scan, manual entry is the fallback). */
export default function FoodSearchScreen({ client, onSelectFood, onCancel }: FoodSearchScreenProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PersistedFoodItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  async function handleSearch() {
    if (!query.trim()) return;
    setSearching(true);
    setError(null);
    const result = await searchFoodItems(client, query.trim());
    setSearching(false);
    setSearched(true);
    if (result.error) {
      setError(result.error);
      return;
    }
    setResults(result.data ?? []);
  }

  return (
    <View style={styles.container} testID="food-search-screen">
      <Text style={styles.title}>Search food</Text>
      <View style={styles.searchRow}>
        <TextInput placeholderTextColor={placeholderColor}
          testID="food-search-input"
          style={styles.input}
          value={query}
          onChangeText={setQuery}
          placeholder="e.g. banana"
          accessibilityLabel="Food search query"
          onSubmitEditing={handleSearch}
          returnKeyType="search"
        />
        <Pressable
          testID="food-search-button"
          style={styles.searchButton}
          disabled={searching}
          onPress={handleSearch}
          accessibilityRole="button"
        >
          <Text style={styles.searchButtonText}>{searching ? '…' : 'Search'}</Text>
        </Pressable>
      </View>

      {error ? (
        <Text testID="food-search-error" style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}

      {searched && !error && results.length === 0 ? (
        <Text testID="food-search-empty" style={styles.muted}>No foods found for &quot;{query}&quot;.</Text>
      ) : null}

      <FlatList
        testID="food-search-results"
        data={results}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <Pressable
            testID={`food-search-result-${item.id}`}
            style={styles.resultRow}
            onPress={() => onSelectFood(item)}
            accessibilityRole="button"
          >
            <Text style={styles.resultName}>{item.name}</Text>
            <Text style={styles.resultMeta}>
              {item.portionDescription} · {item.caloriesPerPortion} kcal
            </Text>
          </Pressable>
        )}
      />

      {/* Credit requested by USDA for FoodData Central (CC0) — docs/licensing/food-dataset-licenses.md */}
      <Text testID="food-search-attribution" style={styles.attribution}>
        Generic food data: USDA Agricultural Research Service, FoodData Central.
      </Text>

      <Pressable testID="food-search-cancel" style={styles.cancelButton} onPress={onCancel} accessibilityRole="button">
        <Text style={styles.cancelButtonText}>Cancel</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: colors.bg },
  muted: { color: colors.muted },
  title: { fontSize: 24, fontWeight: '900', marginBottom: 14, color: colors.text },
  error: { color: colors.danger, marginBottom: 8, fontWeight: '600' },
  cancelButton: { marginTop: 14, alignItems: 'center', paddingVertical: 8 },
  cancelButtonText: { color: colors.muted, fontWeight: '700' },

  attribution: { fontSize: 11, color: colors.faint, marginTop: 10 },
  searchRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  input: { flex: 1, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: 'rgba(0,0,0,0.3)', color: colors.text, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  searchButton: { backgroundColor: colors.accent, borderRadius: 14, paddingHorizontal: 18, justifyContent: 'center' },
  searchButtonText: { color: colors.accentInk, fontWeight: '800' },
  resultRow: { paddingVertical: 14, paddingHorizontal: 14, marginBottom: 8, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  resultName: { fontSize: 15, fontWeight: '700', color: colors.text },
  resultMeta: { fontSize: 13, color: colors.muted, marginTop: 2 },
});

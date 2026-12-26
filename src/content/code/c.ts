/**
 * C snippets for the code-typing course and practice mode.
 * Every snippet was written for Typid; none is copied from another source.
 */

/**
 * C snippets to type, ordered from the fewest symbols to the most.
 * Indented with 4 spaces. See `./index.ts` for the rules every snippet keeps.
 */
export const cSnippets: readonly { title: string; code: string }[] = [
  {
    title: "Swap through pointers",
    code: `void swap(int *left, int *right) {
    int saved = *left;
    *left = *right;
    *right = saved;
}`,
  },
  {
    title: "Clamp a value",
    code: `int clamp(int value, int low, int high) {
    if (value < low) {
        return low;
    }
    if (value > high) {
        return high;
    }
    return value;
}`,
  },
  {
    title: "Print a number",
    code: `#include <stdio.h>
int main(void) {
    int year = 2026;
    printf("Welcome to %d\\n", year);
    return 0;
}`,
  },
  {
    title: "Count digits",
    code: `int count_digits(unsigned int number) {
    int digits = 1;
    while (number >= 10) {
        number /= 10;
        digits++;
    }
    return digits;
}`,
  },
  {
    title: "Sum an array",
    code: `int sum(const int *values, int count) {
    int total = 0;
    for (int i = 0; i < count; i++) {
        total += values[i];
    }
    return total;
}`,
  },
  {
    title: "Struct and distance",
    code: `struct point {
    double x;
    double y;
};
double distance(struct point a, struct point b) {
    double dx = b.x - a.x;
    double dy = b.y - a.y;
    return sqrt(dx * dx + dy * dy);
}`,
  },
  {
    title: "Typedef struct",
    code: `typedef struct {
    char name[32];
    int score;
} Player;
void print_player(const Player *player) {
    printf("%-12s %5d\\n", player->name, player->score);
}`,
  },
  {
    title: "Enum and switch",
    code: `enum color { RED, GREEN, BLUE };
const char *color_name(enum color c) {
    switch (c) {
    case RED:
        return "red";
    case GREEN:
        return "green";
    case BLUE:
        return "blue";
    }
    return "unknown";
}`,
  },
  {
    title: "String length with a pointer",
    code: `size_t string_length(const char *text) {
    const char *end = text;
    while (*end != '\\0') {
        end++;
    }
    return (size_t)(end - text);
}`,
  },
  {
    title: "Copy a string safely",
    code: `void copy_name(char *dest, size_t size, const char *source) {
    if (size == 0) {
        return;
    }
    strncpy(dest, source, size - 1);
    dest[size - 1] = '\\0';
}`,
  },
  {
    title: "Uppercase a string",
    code: `void shout(char *text) {
    for (char *p = text; *p != '\\0'; p++) {
        *p = (char)toupper((unsigned char)*p);
    }
}`,
  },
  {
    title: "Linked list push",
    code: `struct node {
    int value;
    struct node *next;
};
struct node *push(struct node *head, int value) {
    struct node *item = malloc(sizeof *item);
    if (item == NULL) {
        return head;
    }
    item->value = value;
    item->next = head;
    return item;
}`,
  },
  {
    title: "Add numbers from input",
    code: `int main(void) {
    char line[128];
    long total = 0;
    while (fgets(line, sizeof line, stdin) != NULL) {
        total += strtol(line, NULL, 10);
    }
    printf("total: %ld\\n", total);
    return 0;
}`,
  },
  {
    title: "Header file",
    code: `#ifndef STACK_H
#define STACK_H
#include <stdbool.h>
#include <stddef.h>
typedef struct stack stack;
stack *stack_new(size_t capacity);
bool stack_push(stack *s, int value);
bool stack_pop(stack *s, int *value);
void stack_free(stack *s);
#endif`,
  },
  {
    title: "Reverse a string in place",
    code: `void reverse(char *text) {
    size_t length = strlen(text);
    for (size_t i = 0; i < length / 2; i++) {
        char saved = text[i];
        text[i] = text[length - 1 - i];
        text[length - 1 - i] = saved;
    }
}`,
  },
  {
    title: "Bit flags",
    code: `#define FLAG_READ (1u << 0)
#define FLAG_WRITE (1u << 1)
unsigned set_flag(unsigned flags, unsigned flag) {
    return flags | flag;
}
unsigned clear_flag(unsigned flags, unsigned flag) {
    return flags & ~flag;
}
bool has_flag(unsigned flags, unsigned flag) {
    return (flags & flag) != 0;
}`,
  },
  {
    title: "Allocate an array",
    code: `int *make_squares(size_t count) {
    int *squares = malloc(count * sizeof *squares);
    if (squares == NULL) {
        return NULL;
    }
    for (size_t i = 0; i < count; i++) {
        squares[i] = (int)(i * i);
    }
    return squares;
}`,
  },
  {
    title: "Sort with a comparison function",
    code: `static int by_value(const void *a, const void *b) {
    int left = *(const int *)a;
    int right = *(const int *)b;
    return (left > right) - (left < right);
}
void sort_ints(int *values, size_t count) {
    qsort(values, count, sizeof values[0], by_value);
}`,
  },
  {
    title: "Binary search",
    code: `int find(const int *sorted, int count, int target) {
    int low = 0;
    int high = count;
    while (low < high) {
        int middle = low + (high - low) / 2;
        if (sorted[middle] < target) {
            low = middle + 1;
        } else {
            high = middle;
        }
    }
    return (low < count && sorted[low] == target) ? low : -1;
}`,
  },
  {
    title: "Transpose a matrix",
    code: `#define SIZE 3
void transpose(int m[SIZE][SIZE]) {
    for (int row = 0; row < SIZE; row++) {
        for (int col = row + 1; col < SIZE; col++) {
            int saved = m[row][col];
            m[row][col] = m[col][row];
            m[col][row] = saved;
        }
    }
}`,
  },
  {
    title: "Count lines in a file",
    code: `long count_lines(const char *path) {
    FILE *file = fopen(path, "r");
    if (file == NULL) {
        perror(path);
        return -1;
    }
    long lines = 0;
    int ch;
    while ((ch = fgetc(file)) != EOF) {
        lines += (ch == '\\n');
    }
    fclose(file);
    return lines;
}`,
  },
  {
    title: "Command line arguments",
    code: `int main(int argc, char *argv[]) {
    if (argc < 2) {
        fprintf(stderr, "usage: %s <name>\\n", argv[0]);
        return EXIT_FAILURE;
    }
    for (int i = 1; i < argc; i++) {
        printf("Hello, %s!\\n", argv[i]);
    }
    return EXIT_SUCCESS;
}`,
  },
  {
    title: "Grow an array",
    code: `bool append(int **items, size_t *count, size_t *capacity, int value) {
    if (*count == *capacity) {
        size_t bigger = *capacity ? *capacity * 2 : 8;
        int *grown = realloc(*items, bigger * sizeof **items);
        if (grown == NULL) {
            return false;
        }
        *items = grown;
        *capacity = bigger;
    }
    (*items)[(*count)++] = value;
    return true;
}`,
  },
  {
    title: "Macros",
    code: `#define ARRAY_LEN(a) (sizeof(a) / sizeof((a)[0]))
#define MAX(a, b) ((a) > (b) ? (a) : (b))
static const int primes[] = {2, 3, 5, 7, 11, 13};
int largest_prime(void) {
    int best = primes[0];
    for (size_t i = 1; i < ARRAY_LEN(primes); i++) {
        best = MAX(best, primes[i]);
    }
    return best;
}`,
  },
];
